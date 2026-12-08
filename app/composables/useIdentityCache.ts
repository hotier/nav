/**
 * 身份切换缓存清理（登录 / 登出 / 换号）。
 *
 * 安全原则：身份相关缓存（nav.user / session / account / users 等）在切换时
 * 必须先「同步置空」再「异步重取」，绝不能在重取完成前把上一个账号的数据展示出来。
 * Colada 1.x 无 removeQueries，用 setQueryData 同步覆盖为空值，相当于立即让旧数据不可读。
 */
export function useIdentityCache() {
  const queryCache = useQueryCache();

  /** 同步清空身份敏感缓存 + 失效所有按身份隔离的查询（触发重取） */
  async function clearIdentityCaches() {
    // 1. 同步置空：立刻抹掉旧身份，杜绝残留窗口期
    for (const { key, empty } of identityQueryKeys) {
      queryCache.setQueryData(key, empty as never);
    }
    // 2. 失效全部身份相关根，触发后台重取（拿到新身份数据）
    await queryCache.invalidateQueries({ key: allUserRoots });
  }

  return { clearIdentityCaches };
}
