/**
 * Pinia Colada 查询键与失效映射。
 * 键的第一个元素是「根」，按根失效可覆盖该域内所有查询。
 */
export const qk = {
  session: () => ["auth", "session"] as const,
  nav: () => ["nav"] as const,
  homeLinks: () => ["links", "home"] as const,
  search: (q: string) => ["search", q] as const,
  stats: () => ["dashboard", "stats"] as const,
  manageLinks: () => ["links", "manage"] as const,
  manageCategories: () => ["categories", "manage"] as const,
  users: () => ["users"] as const,
  account: () => ["account"] as const,
  auditLogs: (params: Record<string, unknown>) => ["auditLogs", params] as const,
};

const ROOTS = {
  auth: ["auth"],
  nav: ["nav"],
  links: ["links"],
  search: ["search"],
  dashboard: ["dashboard"],
  categories: ["categories"],
  users: ["users"],
  account: ["account"],
} as const;

/** 写操作后按实体失效的查询根集合（与 useDataSync 广播共用） */
export const entityRoots: Record<"Link" | "Category" | "User", readonly (readonly string[])[]> = {
  Link: [ROOTS.links, ROOTS.search, ROOTS.dashboard, ROOTS.categories, ROOTS.nav],
  Category: [ROOTS.nav, ROOTS.links, ROOTS.categories, ROOTS.dashboard],
  User: [ROOTS.nav, ROOTS.links, ROOTS.categories, ROOTS.dashboard, ROOTS.auth, ROOTS.users],
};

export const sessionRoot = ROOTS.auth;

/**
 * 身份切换（登录 / 登出 / 换号）时需要失效的全部查询根。
 * 这些查询的数据都按 userId / 登录态隔离，不清会串用上一个身份的缓存。
 */
export const allUserRoots: readonly (readonly string[])[] = Object.values(ROOTS);

/**
 * 身份敏感、切换时必须「先同步清空再重取」的查询键。
 * 这类数据直接渲染用户身份/私有内容，仅靠 invalidate（异步重取）会留下窗口期，
 * 在重取完成前把上一个账号的信息展示出来。所以先在内存里同步置空（游客态），再触发重取。
 * Colada 1.x 无 removeQueries，用 setQueryData 同步覆盖成空值达到"立即不可读"的效果。
 */
export const identityQueryKeys: ReadonlyArray<{ key: readonly string[]; empty: unknown }> = [
  { key: ["nav"], empty: { user: null, categories: [] } },
  { key: ["auth", "session"], empty: { user: null } },
  { key: ["account"], empty: null },
  { key: ["users"], empty: [] },
];

/**
 * 查询失败时退回空值而不是让 SSR 抛 500（错误对象也无法序列化进 payload）。
 * 页面已有空态兜底，与旧 useAsyncData 行为一致。
 */
export function withFallback<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch((error) => {
    console.warn("[query] 请求失败，使用空数据兜底:", error);
    return fallback;
  });
}
