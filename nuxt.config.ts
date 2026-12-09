export default defineNuxtConfig({
  compatibilityDate: "2026-10-30",
  devtools: { enabled: false },
  css: ["~/assets/css/main.css"],
  modules: [
    "@nuxt/ui",
    "@pinia/nuxt",
    "@pinia/colada-nuxt",
    "nuxt-auth-utils",
    "nuxt-security",
    "@nuxt/eslint",
  ],
  app: {
    head: {
      titleTemplate: "%s · OneNav",
      htmlAttrs: { lang: "zh-CN" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#0f172a" },
      ],
      link: [
        // 位图 favicon 优先：浏览器对小尺寸 SVG 渐变渲染不稳，PNG/ICO 最忠实
        { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png?v=3" },
        { rel: "icon", type: "image/svg+xml", href: "/icon.svg?v=3" },
        { rel: "shortcut icon", href: "/favicon.ico?v=3" },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png?v=3" },
        { rel: "manifest", href: "/manifest.json" },
      ],
      // color-mode 已注入首帧脚本；这里仅补齐「5 天过期回 system」并纠正 class
      script: [
        {
          key: "theme-init",
          innerHTML: `(function(){try{var t=localStorage.getItem("theme");var e=localStorage.getItem("theme-expiry");if(e&&Date.now()>Number(e)){t=null;localStorage.removeItem("theme");localStorage.removeItem("theme-expiry");}var d=t==="dark"||((!t||t==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.classList.toggle("light",!d);}catch(_){}})();`,
          tagPosition: "head",
        },
      ],
    },
  },
  colorMode: {
    preference: "system",
    fallback: "light",
    storageKey: "theme",
    classSuffix: "",
  },
  icon: {
    serverBundle: { collections: ["lucide"] },
    // 构建时扫描源码里用到的 i-lucide-* 图标，内联进客户端 bundle：
    // 图标随包加载、首次弹出菜单也即时显示，不再按需从网络拉取（消除菜单图标延迟）。
    clientBundle: { scan: true },
  },
  // 本项目只用系统字体栈；关闭远程字体 provider，避免离线/Workers 构建期联网
  fonts: {
    providers: { google: false, googleicons: false },
  },
  runtimeConfig: {
    // 仅服务端可读，运行期由 NUXT_* 环境变量覆盖；不在构建期烘焙密钥
    databaseUrl: "",
    authSecret: "",
    upstashRedisRestUrl: "",
    upstashRedisRestToken: "",
    resendApiKey: "",
    resendFrom: "",
    // URL 识别第三方兜底服务的 key（均可选，留空则用匿名免费档）：
    // NUXT_MICROLINK_API_KEY / NUXT_JINA_API_KEY
    microlinkApiKey: "",
    jinaApiKey: "",
    // nuxt-auth-utils 密封会话：password 由 NUXT_SESSION_PASSWORD 注入（构建产物中只读，不可运行期赋值）
    session: {
      name: "onenav_session",
      maxAge: 60 * 60 * 24 * 30,
      password: "",
      cookie: {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  security: {
    // CSRF 由 server/middleware/csrf.ts 做 Origin/Host 校验；nuxt-csurf 需要双提交 token，不适用
    csrf: false,
    xssValidator: false,
    rateLimiter: false,
    allowedMethodsRestricter: false,
    sri: false,
    nonce: false,
    removeLoggers: false,
    // 先以 report-only 观察，不阻断第三方头像/图标等资源
    contentSecurityPolicyReportOnly: true,
    requestSizeLimiter: {
      maxRequestSizeInBytes: 8_000_000,
      maxUploadFileRequestInBytes: 8_000_000,
    },
    headers: {
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        "default-src": ["'self'"],
        "script-src": ["'self'", "'unsafe-inline'"],
        "style-src": ["'self'", "'unsafe-inline'", "https:"],
        "img-src": ["'self'", "data:", "https:"],
        "font-src": ["'self'", "data:", "https:"],
        "connect-src": ["'self'"],
        "frame-ancestors": ["'self'"],
        "base-uri": ["'self'"],
        "form-action": ["'self'"],
        "object-src": ["'none'"],
      },
    },
  },
  typescript: { strict: true },

  // ── Vercel 部署优化 ───────────────────────────────────────────────
  // 重要：本项目的 /api/nav、/api/links、/api/categories 等响应「随登录身份变化」，
  // 且未设置 Vary: Cookie，因此 **不能** 给路由加边缘 swr/缓存（会把登录态数据
  // 串给 anon）。个性化数据的缓存交由应用层「版本化键 + userId 隔离」的 swr 处理
  // （server/utils/cache.ts），这里只做与身份无关的安全项。
  nitro: {
    preset: "vercel",
  },

  routeRules: {
    // 管理后台：纯登录态 SPA，SSR 无意义且是冷启动放大器
    "/dashboard/**": { ssr: false },

    // 纯静态 / 与身份无关的公共资源才走边缘缓存
    "/icon.svg": { headers: { "cache-control": "public, max-age=86400, immutable" } },
    "/favicon.ico": { headers: { "cache-control": "public, max-age=86400, immutable" } },
  },
});
