import type { PiniaColadaOptions } from "@pinia/colada";

export default {
  queryOptions: {
    // 60s 内重新进入页面直接用缓存，不重新请求；写操作通过失效（版本号）立即重取。
    staleTime: 60_000,
    // 内存缓存保留 10 分钟：离开页面后更快切回无需重新加载。
    gcTime: 10 * 60_000,
    // 切换窗口/标签聚焦时不再自动重取（避免"切回来又加载"的观感）。
    // 跨标签数据一致性由 BroadcastChannel（useDataSync）负责即时失效。
    refetchOnWindowFocus: false,
  },
} satisfies PiniaColadaOptions;
