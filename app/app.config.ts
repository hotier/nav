export default defineAppConfig({
  ui: {
    colors: {
      primary: "blue",
      neutral: "slate",
    },
    /**
     * Switch 视觉增强。
     *
     * 默认主题的未选中轨道是 `bg-accented`（≈ --color-secondary，亮色下 hsl(240 5% 96%)），
     * 放在浅色卡片或 bg-muted/20 容器里几乎与背景同色，看不出这是个开关。
     * 这里只改颜色相关的 slot，尺寸档位沿用默认：
     *   - 未选中轨道：中灰（muted-foreground/40）+ 描边，保证在浅/深底上都可见
     *   - 滑块：纯白 + 阴影 + 细描边，与轨道拉开层次（深色模式同样成立）
     */
    switch: {
      slots: {
        base: [
          "inline-flex items-center shrink-0 rounded-full border-2 border-transparent focus-visible:outline-3",
          // 未选中：中灰轨道 + 描边，浅色底上不再与背景同色
          "data-[state=unchecked]:bg-muted-foreground/40 data-[state=unchecked]:border-border",
          "dark:data-[state=unchecked]:bg-muted-foreground/30 dark:data-[state=unchecked]:border-border",
          "transition-[background] duration-200 ease-out",
        ],
        thumb: [
          "group pointer-events-none rounded-full bg-white shadow-md ring-1 ring-black/10",
          "dark:bg-slate-100 dark:ring-white/20",
          "transition-transform duration-200 ease-out motion-reduce:transition-none",
          "data-[state=unchecked]:translate-x-0 data-[state=unchecked]:rtl:-translate-x-0",
          "flex items-center justify-center",
        ],
      },
    },

    /*
     * ── 弹窗/浮层动画规范（硬约定）────────────────────────────────
     * 1. 所有弹窗、浮层（UModal / USlideover / UPopover / UDropdownMenu /
     *    UCommandPalette / UDialog）一律「从哪来回哪去」：进场与退场方向必须
     *    对称一致，由组件原生过渡保证。
     * 2. 优先使用 Nuxt UI / Reka UI 原生过渡，不要自定义 transition slot、
     *    不要覆盖 overlay/content 的定位与 animation 类。
     * 3. content slot 只允许追加“尺寸/间距/圆角”类（max-w-*、p-*、rounded-*），
     *    不得追加 fixed/absolute/inset/top/left/translate/animate-* 等会
     *    破坏定位或过渡的类。
     *
     * 历史教训：曾给 content 追加 fixed / w-* / max-h-*，覆盖掉主题里负责居中
     * 与侧边定位的关键类（`top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2`、
     * `inset-y-0 right-0`），导致弹窗跑到视口左上、抽屉贴错边、进出动画不对称。
     * 默认主题已自带 scale/fade 进出自配对动画，无需再定制。
     */
  },
});
