import { destroySession, getSession } from "~~/server/utils/session";
import { getDb } from "~~/server/utils/db";
import { recordAudit } from "~~/server/utils/audit";

export default defineEventHandler(async (event) => {
  const session = await getSession(event);
  await destroySession(event);
  if (session?.user?.id) {
    await recordAudit(getDb(), event, {
      operator: session.user,
      action: "logout",
      entityType: "Auth",
      entityId: session.user.id,
      entityLabel: session.user.email ?? session.user.name ?? session.user.id,
    }).catch(() => {});
  }
  return { success: true };
});
