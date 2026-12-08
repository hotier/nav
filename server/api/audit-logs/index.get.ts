import { requireSession } from "~~/server/utils/session";
import { adminOnly } from "~~/server/utils/permissions";
import { defineApiHandler } from "~~/server/utils/api";
import { queryAuditLogs } from "~~/server/utils/audit";

/**
 * 操作审计日志查询（仅管理员）。
 * 只读、直查 DB、不缓存：管理类低频接口，日志必须实时准确。
 */
export default defineApiHandler(async (event) => {
  const session = await requireSession(event);
  adminOnly(session);

  const q = getQuery(event);
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

  const page = parseInt(String(q.page || "1"), 10) || 1;
  const pageSize = parseInt(String(q.pageSize || "30"), 10) || 30;

  return queryAuditLogs({
    page,
    pageSize,
    action: str(q.action),
    entityType: str(q.entityType),
    operatorId: str(q.operatorId),
    keyword: str(q.keyword),
  });
});
