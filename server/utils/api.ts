/**
 * API 响应约定：错误统一返回 { error: string }，HTTP 状态码表达类别。
 * 前端 fetcher 直接读取 body.error 展示 toast。
 */
import { type H3Event, type H3Error, getMethod, isError, setResponseStatus } from "h3";
import { getSession } from "./session";
import { safeRecordAudit, type AuditAction, type AuditEntityType } from "./audit";

export function fail(event: H3Event, statusCode: number, message: string) {
  setResponseStatus(event, statusCode);
  return { error: message };
}

/** 从请求路径 + 方法推导「动作名」用于失败留痕（如 POST /api/links → link.create） */
function inferFailureAction(event: H3Event): { action: string; entityType: AuditEntityType } {
  const method = getMethod(event).toUpperCase();
  const path = event.path || "";
  const verbMap: Record<string, string> = {
    POST: "create",
    PUT: "update",
    PATCH: "update",
    DELETE: "delete",
  };
  // /api/<entity>/...
  const m = path.match(/^\/api\/([a-z-]+)/i);
  const seg = (m?.[1] || "unknown").toLowerCase();
  const entityMap: Record<string, { entityType: AuditEntityType; noun: string }> = {
    links: { entityType: "Link", noun: "link" },
    categories: { entityType: "Category", noun: "category" },
    users: { entityType: "User", noun: "user" },
    account: { entityType: "Account", noun: "account" },
    auth: { entityType: "Auth", noun: "auth" },
    "import-export": { entityType: "Link", noun: "import" },
  };
  const entity = entityMap[seg] ?? { entityType: "System" as AuditEntityType, noun: seg };
  const verb = verbMap[method] ?? method.toLowerCase();
  // 认证类：login/logout/register 已自带语义，直接从末段取
  if (seg === "auth") {
    const last = path.split("/").filter(Boolean).pop() || "auth";
    return { action: `auth.${last}.failed`, entityType: "Auth" };
  }
  return { action: `${entity.noun}.${verb}.failed`, entityType: entity.entityType };
}

/** 失败留痕：仅对写操作（非 GET）记录，绝不影响响应 */
async function recordFailure(event: H3Event, status: number, message: string) {
  const method = getMethod(event).toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  try {
    let operator: { id: string; name: string | null } | null = null;
    try {
      const session = await getSession(event);
      if (session?.user?.id) operator = { id: session.user.id, name: session.user.name };
    } catch {
      // 会话解析失败不影响留痕
    }
    const { action, entityType } = inferFailureAction(event);
    await safeRecordAudit(event, {
      operator,
      action: action as AuditAction,
      entityType,
      details: {
        success: false,
        method,
        path: event.path,
        status,
        error: message,
      },
    });
  } catch (e) {
    console.error("[audit] 记录失败留痕出错:", e);
  }
}

/**
 * 包装业务 handler：把 createError（含权限中间件抛出的 401/403）统一转成
 * { error } 响应体，未预期异常记录日志并返回 500。
 *
 * 失败留痕：抛异常（≥400）或 handler 返回 { error } 时，自动写一条 `*.failed`
 * 审计日志——保证「失败也有日志可查」。
 */
export function defineApiHandler<T>(handler: (event: H3Event) => Promise<T> | T) {
  return defineEventHandler(async (event) => {
    try {
      const result = await handler(event);
      // handler 通过 fail()/return { error } 表达的失败：补一条失败日志
      if (result && typeof result === "object" && "error" in (result as Record<string, unknown>)) {
        const status = (event.node.res.statusCode as number) || 400;
        if (status >= 400) {
          await recordFailure(event, status, String((result as Record<string, unknown>).error));
        }
      }
      return result;
    } catch (err) {
      if (isError(err)) {
        const e = err as H3Error;
        const status = e.statusCode || 500;
        if (status >= 500) console.error("[api]", e);
        setResponseStatus(event, status);
        const message = e.statusMessage || e.message || "请求失败";
        await recordFailure(event, status, message);
        return { error: message };
      }
      console.error("[api]", err);
      setResponseStatus(event, 500);
      await recordFailure(event, 500, err instanceof Error ? err.message : String(err));
      return { error: "服务器内部错误" };
    }
  });
}

/** 从请求体读取 JSON（h3 的 readBody 在空 body 时返回 undefined） */
export function bodyOf(event: H3Event): Promise<Record<string, unknown>> {
  return readBody<Record<string, unknown>>(event).then((b) => b ?? {});
}
