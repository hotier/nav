/**
 * 部署时自动迁移（幂等）。
 *
 * 语义：读取迁移文件夹 drizzle/，与库里的 __drizzle_migrations 比对——
 *   - 已应用的全部跳过；
 *   - 未应用的按顺序执行（含首次建表）。
 * 因此「有表且完整就跳过，不完整就补建」自动成立。
 *
 * 连接串取 process.env.DATABASE_URL（Vercel 构建期注入的生产库）。
 * 迁移失败 → 非零退出，阻断部署（避免表结构不完整就上线导致运行期 500）。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import crypto from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadUrl() {
  let url = process.env.DATABASE_URL || "";
  if (!url) {
    // 兜底：尝试读本地 .env（仅本地/CI 有该文件；Vercel 用注入的环境变量）
    try {
      const env = readFileSync(join(__dirname, "..", ".env"), "utf8");
      const m = env.match(/DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/);
      if (m) url = m[1];
    } catch {
      /* ignore */
    }
  }
  return url;
}

async function main() {
  const url = loadUrl();
  if (!url) {
    console.error("[migrate-deploy] 缺少 DATABASE_URL，跳过（未配置则无法迁移）");
    process.exit(0);
  }
  const masked = url.replace(/:\/\/[^@]*@/, "://***@").split("/").slice(0, 3).join("/");
  console.log(`[migrate-deploy] 目标库: ${masked}`);

  const sql = neon(url);
  const db = drizzle(sql);

  // 先看当前已应用的迁移 hash 集合，判断是否有待应用迁移（纯日志，便于排查）
  try {
    const applied = await sql`SELECT hash FROM drizzle.__drizzle_migrations`;
    console.log(`[migrate-deploy] 已应用迁移 ${applied.length} 条`);
  } catch {
    console.log("[migrate-deploy] 尚无 __drizzle_migrations（首次迁移）");
  }

  try {
    await migrate(db, { migrationsFolder: join(__dirname, "..", "drizzle") });
    console.log("[migrate-deploy] 迁移完成（已是最新则自动跳过）");
  } catch (err) {
    console.error("[migrate-deploy] 迁移失败:", err);
    process.exit(1);
  }
}

main();
