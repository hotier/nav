/**
 * Upstash Redis 客户端（惰性单例 + 连通性探测 + 内存降级）
 *
 * 双模式开关：
 *   - 配置了 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN → 候选启用 Redis。
 *   - 但「有变量」不等于「连通可用」：token 错、实例删除、域名不通都会让调用失败。
 *     因此本模块对 Redis 做**一次性连通性探测**（PING），只有探测通过才真正使用；
 *     探测未完成或失败 → getRedis() 返回 null，全站自动降级为单实例内存实现。
 *   - 探测结果在 warm 实例内缓存在模块级，不会每次请求都探测。
 *
 * 语义保证：
 *   - 连不通时彻底不碰 Redis（避免每次请求都做一次失败往返）。
 *   - 任何时候都有内存兜底，绝不因 Redis 不可用而影响功能。
 *
 * 版本号缓存键仍由 DB（AppSetting）承载，Redis 只放数据/计数，两者互不干扰。
 */

import { Redis } from "@upstash/redis";

/** 缓存键前缀，与限流键（nav:rl:*）隔离 */
export const CACHE_KEY_PREFIX = "nav:cache:";
/** 限流计数键前缀 */
export const RATE_LIMIT_KEY_PREFIX = "nav:rl:";
/** URL 识别结果缓存前缀（按规范化后的完整 URL，跨用户共享） */
export const RECOG_CACHE_PREFIX = "nav:recog:";
/** favicon 图片字节缓存前缀（按域名，二进制 base64） */
export const ICON_CACHE_PREFIX = "nav:icon:";
/** 用户认证信息缓存前缀（tokenVersion + role，按 userId） */
export const USER_CACHE_PREFIX = "nav:user:";

let _client: Redis | null | undefined;
/** 探测结果：undefined=未探测，true=可用，false=不可用 */
let _healthy: boolean | undefined;
/** 进行中的探测，避免并发重复探测 */
let _probe: Promise<boolean> | null = null;

function buildClient(): Redis | null {
  if (_client !== undefined) return _client;
  const config = useRuntimeConfig();
  const url =
    (config.upstashRedisRestUrl as string | undefined) || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    (config.upstashRedisRestToken as string | undefined) || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    _client = null;
    return null;
  }
  _client = new Redis({ url, token });
  return _client;
}

/**
 * 探测 Redis 连通性（一次性，结果缓存）。
 * 返回 true=可用；false=未配置或探测失败。
 */
export async function ensureRedisReady(): Promise<boolean> {
  if (_healthy !== undefined) return _healthy;
  if (_probe) return _probe;

  const client = buildClient();
  if (!client) {
    _healthy = false;
    return false;
  }

  _probe = (async () => {
    try {
      // 带超时的 PING 探测，避免网络卡住拖慢请求（Upstash REST 一般很快）
      const pong = await Promise.race([
        client.ping(),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("redis ping timeout")), 1500)),
      ]);
      _healthy = typeof pong === "string" ? pong.toUpperCase() === "PONG" || pong.length > 0 : pong != null;
      if (!_healthy) console.warn("[redis] 探测未通过，降级为内存实现");
    } catch (err) {
      _healthy = false;
      console.warn("[redis] 连通性探测失败，降级为内存实现:", (err as Error)?.message);
    } finally {
      _probe = null;
    }
    return _healthy === true;
  })();

  return _probe;
}

/**
 * 获取 Redis 客户端（同步）。
 * 仅在「已探测且连通」时返回 client；未探测/探测失败一律返回 null（调用方走内存兜底）。
 * 若尚未探测，会在后台发起一次探测，供后续 warm 请求使用。
 */
export function getRedis(): Redis | null {
  if (_healthy === undefined) {
    // 首次：后台探测，本次请求先走内存，避免阻塞首屏
    void ensureRedisReady();
    return null;
  }
  if (!_healthy) return null;
  return buildClient();
}

export function isRedisEnabled(): boolean {
  return _healthy === true;
}
