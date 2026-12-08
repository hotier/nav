import { requireSession } from "~~/server/utils/session";
import { adminOnly } from "~~/server/utils/permissions";
import { defineApiHandler } from "~~/server/utils/api";
import { listAuditLogsForExport } from "~~/server/utils/audit";

/** CSV 单元格转义：含逗号/引号/换行时用双引号包裹，内部双引号翻倍 */
function csvCell(value: unknown): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** 按北京时间（Asia/Shanghai, +08:00）格式化，供导出 CSV 使用，避免时区歧义 */
function formatBeijingTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/**
 * GET /api/audit-logs/export —— 导出操作日志为 CSV（仅管理员）。
 * 复用与列表页一致的筛选条件（keyword / action / entityType），导出全部匹配结果。
 */
export default defineApiHandler(async (event) => {
  const session = await requireSession(event);
  adminOnly(session);

  const q = getQuery(event);
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

  const rows = await listAuditLogsForExport({
    action: str(q.action),
    entityType: str(q.entityType),
    operatorId: str(q.operatorId),
    keyword: str(q.keyword),
  });

  const header = ["时间", "操作人", "操作", "对象类型", "对象", "对象ID", "详情", "IP", "User-Agent"];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows) {
    // 时间用本地可读格式（导出便于直接看）
    const created = r.createdAt ? new Date(r.createdAt) : null;
    // 统一按北京时间（Asia/Shanghai）导出，标注 +08:00，避免时区歧义
    const timeStr = created && !Number.isNaN(created.getTime())
      ? formatBeijingTime(created)
      : "";
    lines.push(
      [
        timeStr,
        r.operatorName || r.operatorId || "",
        r.action,
        r.entityType,
        r.entityLabel || "",
        r.entityId || "",
        r.details || "",
        r.ip || "",
        r.userAgent || "",
      ]
        .map(csvCell)
        .join(","),
    );
  }

  // 前置 BOM，Excel 打开中文不乱码
  const csv = "\uFEFF" + lines.join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  setResponseHeaders(event, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="audit-logs-${stamp}.csv"`,
  });
  return csv;
});
