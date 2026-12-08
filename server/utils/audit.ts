/**
 * 操作审计日志（AuditLog）—— 写入与查询
 *
 * 目的：记录「谁、在什么时候、对什么实体做了什么、关键参数是什么」，供操作后排查。
 *
 * 写入约定：
 *   - 必须在业务写入的同一个 getDbPool().transaction 内调用 recordAudit(tx, ...)，
 *     保证「业务数据提交」与「审计日志写入」原子：业务回滚则日志一起回滚（不会留下假日志）。
 *   - 但审计日志表不在缓存版本体系里（读它不需要版本键），因此不调用 incrementTableVersion。
 *   - 日志失败不得阻断业务：由调用方在事务内 await，若日志写入抛错则整体回滚是**可接受**的
 *     （宁可整单失败，也不产生「业务成功但无审计」的黑洞）；对非关键路径可选择 try/catch 包裹。
 *
 * 查询约定：仅管理员可读（见 server/api/audit-logs/index.get.ts）。
 */
import { and, count, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import type { H3Event } from "h3";
import { getHeader } from "h3";
import type { Db, DbPool } from "./db";
import { getDb } from "./db";
import { getClientIp } from "./rate-limit";
import type { SessionUser } from "./session";
import { auditLogs } from "~~/server/database/schema";

/** 事务回调客户端类型（getDbPool().transaction 的 tx 参数） */
export type TxClient = Parameters<Parameters<DbPool["transaction"]>[0]>[0];
/** recordAudit 接受的写入客户端：HTTP 读库 / Pool / 事务 tx */
export type AuditWriteClient = Db | DbPool | TxClient;

/** 审计动作枚举（尽量收敛，便于前端筛选与统计） */
export type AuditAction =
  | "login"
  | "logout"
  | "register"
  | "password.reset"
  | "password.forgot"
  | "account.update"
  | "link.create"
  | "link.update"
  | "link.delete"
  | "link.reorder"
  | "category.create"
  | "category.update"
  | "category.delete"
  | "user.create"
  | "user.update"
  | "user.delete"
  | "import";

export type AuditEntityType = "Auth" | "Account" | "Link" | "Category" | "User" | "System";

export interface RecordAuditInput {
  /** 操作人（可为空：匿名/注册等无会话场景） */
  operator?: Pick<SessionUser, "id" | "name"> | null;
  action: AuditAction | (string & {});
  entityType: AuditEntityType;
  entityId?: string | null;
  entityLabel?: string | null;
  /** 关键参数 / 前后快照，会 JSON 序列化后存入 details */
  details?: Record<string, unknown> | null;
}

/** 从 event 中取 ip / user-agent 快照 */
export function requestMeta(event: H3Event): { ip: string | null; userAgent: string | null } {
  return {
    ip: getClientIp(event) || null,
    userAgent: getHeader(event, "user-agent") || null,
  };
}

/**
 * 写入一条审计日志（在调用方事务内）。
 *
 * 语义：业务成功路径与业务写入同事务提交；但**审计自身失败绝不拖垮业务**——
 * 内部 try/catch，写入异常只 console.error 告警。这样即使审计表/字段异常，
 * 业务也不会因日志而 500（曾因 AuditLog 表缺失导致建链接整体回滚）。
 * 失败/异常场景的留痕由 defineApiHandler 的统一失败钩子（safeRecordAudit）兜底。
 *
 * @param db   事务客户端（建议传 tx，与业务写入同事务）或 getDb()
 * @param event 用于提取 ip / UA
 */
export async function recordAudit(
  db: AuditWriteClient,
  event: H3Event,
  input: RecordAuditInput,
): Promise<void> {
  try {
    await insertAudit(db, event, input);
  } catch (error) {
    console.error("[audit] 写入审计日志失败（不影响业务）:", error);
  }
}

/**
 * 安全写入审计日志：永远不抛错，内部自动降级到 getDb()。
 * 用于失败留痕、非事务路径等「日志必须尽力写、但绝不能影响请求结果」的场景。
 */
export async function safeRecordAudit(event: H3Event, input: RecordAuditInput): Promise<void> {
  try {
    await insertAudit(getDb(), event, input);
  } catch (error) {
    console.error("[audit] safeRecordAudit 写入失败:", error);
  }
}

/** 实际插入（会抛错，供上面两个包装层捕获） */
async function insertAudit(
  db: AuditWriteClient,
  event: H3Event,
  input: RecordAuditInput,
): Promise<void> {
  const meta = requestMeta(event);
  let details: string | null = null;
  if (input.details) {
    try {
      details = JSON.stringify(input.details);
    } catch {
      details = null;
    }
  }

  await db.insert(auditLogs).values({
    operatorId: input.operator?.id ?? null,
    operatorName: input.operator?.name ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    entityLabel: input.entityLabel ?? null,
    details,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  // 写日志时顺带概率性清理过期日志（不依赖任何定时任务）
  await maybePruneAuditLogs();
}

/**
 * 审计日志保留天数（可改）。超过该天数的旧日志会在写入时被概率性清理。
 * 需要保留更久就调大；想更省存储就调小。
 */
const AUDIT_RETENTION_DAYS = 90;
/** 每次写入触发清理的概率（1/N）：约 1/100 的概率清理一次，摊薄写入开销 */
const AUDIT_PRUNE_ONE_IN = 100;

/**
 * 概率性清理过期审计日志：约每 AUDIT_PRUNE_ONE_IN 次写入执行一次，
 * 删除 createdAt 早于「保留期」的记录。失败只告警，绝不影响写入/业务。
 *
 * 之所以放在写入路径而非定时任务：项目部署在 Vercel（无长驻进程），
 * 写入即清理无需额外调度，成本被概率摊薄，几乎不增加写入延迟。
 */
async function maybePruneAuditLogs(): Promise<void> {
  if (Math.random() >= 1 / AUDIT_PRUNE_ONE_IN) return;
  try {
    await getDb().execute(
      sql`DELETE FROM "AuditLog" WHERE "createdAt" < now() - (${AUDIT_RETENTION_DAYS} || ' days')::interval`,
    );
  } catch (error) {
    console.error("[audit] 清理过期日志失败（忽略）:", error);
  }
}

export interface AuditQuery {
  page?: number;
  pageSize?: number;
  /** 按操作类型精确筛选 */
  action?: string;
  /** 按实体类型精确筛选 */
  entityType?: string;
  /** 按操作人 id 精确筛选 */
  operatorId?: string;
  /** 关键词：匹配 entityLabel / entityId / action */
  keyword?: string;
}

/** 分页查询审计日志（倒序，最新在前） */
export async function queryAuditLogs(q: AuditQuery) {
  const page = Math.max(1, q.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, q.pageSize ?? 30));
  const skip = (page - 1) * pageSize;

  const conditions: Array<SQL | undefined> = [];
  if (q.action) conditions.push(eq(auditLogs.action, q.action));
  if (q.entityType) conditions.push(eq(auditLogs.entityType, q.entityType));
  if (q.operatorId) conditions.push(eq(auditLogs.operatorId, q.operatorId));
  if (q.keyword) {
    const kw = `%${q.keyword}%`;
    conditions.push(
      or(
        like(auditLogs.entityLabel, kw),
        like(auditLogs.entityId, kw),
        like(auditLogs.action, kw),
        like(auditLogs.operatorName, kw),
      ),
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const db = getDb();
  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(auditLogs)
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .offset(skip)
      .limit(pageSize),
    db.select({ value: count() }).from(auditLogs).where(where),
  ]);

  return { data: rows, total: Number(totals[0]?.value ?? 0), page, pageSize };
}

/** 导出用：按筛选条件取全部匹配日志（倒序），带安全上限防止拖垮内存 */
export async function listAuditLogsForExport(q: AuditQuery, limit = 10000) {
  const conditions: Array<SQL | undefined> = [];
  if (q.action) conditions.push(eq(auditLogs.action, q.action));
  if (q.entityType) conditions.push(eq(auditLogs.entityType, q.entityType));
  if (q.operatorId) conditions.push(eq(auditLogs.operatorId, q.operatorId));
  if (q.keyword) {
    const kw = `%${q.keyword}%`;
    conditions.push(
      or(
        like(auditLogs.entityLabel, kw),
        like(auditLogs.entityId, kw),
        like(auditLogs.action, kw),
        like(auditLogs.operatorName, kw),
      ),
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;

  return getDb()
    .select()
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}
