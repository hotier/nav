/**
 * 滑动窗口限流器 —— Redis 优先，内存降级
 *
 * 用于认证类接口（忘记密码发码、验证码校验、注册等）的补充限流：
 *   - 与账号级持久化冷却（DB verificationToken）配合使用
 *   - 覆盖"账号不存在"等不落库的路径，防止限流被绕过
 *   - 提供 IP 维度整体频率控制
 *
 * 后端选择（见 lib/redis.ts）：
 *   - 配置 Upstash Redis → Lua 原子 INCR + PEXPIRE，跨实例精确计数
 *     （多实例 / Serverless 部署必须，否则每个实例各自计数可被绕过）
 *   - 未配置 → 单实例内存 Map
 *
 * IP 取自反向代理注入的头，生产环境应确保代理可信。
 */

import type { H3Event } from "h3";
import { getHeader } from "h3";
import { RATE_LIMIT_KEY_PREFIX, getRedis } from "./redis";

const buckets = new Map<string, { count: number; resetAt: number }>();

// Redis Lua：原子递增并设置首次过期（避免 INCR/EXPIRE 两步的竞态窗口）
const INCR_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
`;

/**
 * 检查并计数：超限返回 true
 * @param key     限流维度标识（如 `forgot:ip:1.2.3.4`）
 * @param limit   窗口内允许的最大次数
 * @param windowMs 窗口时长（毫秒）
 */
export async function isRateLimited(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  const client = getRedis();

  if (client) {
    const rkey = RATE_LIMIT_KEY_PREFIX + key;
    try {
      const count = await client.eval<[string], number>(INCR_SCRIPT, [rkey], [String(windowMs)]);
      return count > limit;
    } catch (err) {
      // Redis 偶发失败 → 回退内存计数（绝不因限流后端异常影响登录等接口）
      console.warn("[rate-limit] Redis 计数失败，回退内存:", (err as Error)?.message);
    }
  }

  // ---- 内存后端（单实例 / Redis 不可用时兜底） ----
  const now = Date.now();
  const bucket = buckets.get(key);

  // 无记录或窗口已过 → 重置窗口并放行
  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }

  bucket.count += 1;

  // 防止恶意注入大量 key 导致内存膨胀：超过阈值时惰性清理过期项
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) {
      if (now >= v.resetAt) buckets.delete(k);
    }
  }

  return bucket.count > limit;
}

/**
 * 获取真实客户端 IP。
 *
 * 部署在 Vercel / Cloudflare 等带代理/CDN 的环境时，`req.socket.remoteAddress`
 * 拿到的多是边缘节点/代理 IP，真实客户端在代理注入的请求头里。按可信度优先级取：
 *
 * 1. `cf-connecting-ip` —— Cloudflare 专属，CF 会强制覆盖为真实客户端，客户端无法伪造。
 * 2. `x-vercel-forwarded-for` / `x-real-ip` —— Vercel 边缘 / 常见 Nginx 注入的真实 IP。
 * 3. `x-forwarded-for` 首段 —— 最左即原始客户端，但可能被客户端伪造（仅在前几项都缺失时兜底）。
 * 4. 均缺失 → "unknown"。
 *
 * 说明：审计场景要的是「真实操作客户端」，故优先使用平台专属且不可伪造的头；
 * 若链路存在自建反代且信任不完整，应确保最外层代理用覆盖而非追加写入上述头。
 */
export function getClientIp(event: H3Event): string {
  const pick = (name: string): string => {
    const v = getHeader(event, name);
    return v ? (v.split(",")[0] ?? "").trim() : "";
  };

  // 1. Cloudflare 真实客户端（不可伪造）
  const cf = pick("cf-connecting-ip");
  if (cf) return cf;

  // 2. Vercel 边缘 / 常见反代注入
  const vercel = pick("x-vercel-forwarded-for");
  if (vercel) return vercel;

  const realIp = pick("x-real-ip");
  if (realIp) return realIp;

  // 3. X-Forwarded-For 首段兜底（最左=客户端，但可被伪造，仅兜底）
  const fwd = pick("x-forwarded-for");
  if (fwd) return fwd;

  return "unknown";
}

/** 清空全部限流记录（测试/调试用） */
export async function clearRateLimits(): Promise<void> {
  const client = getRedis();
  if (client) {
    const pattern = RATE_LIMIT_KEY_PREFIX + "*";
    let cursor = 0;
    do {
      const [next, keys] = await client.scan(cursor, { match: pattern, count: 100 });
      cursor = Number(next);
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== 0);
    return;
  }
  buckets.clear();
}
