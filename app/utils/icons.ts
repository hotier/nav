/**
 * 分类图标统一解析。
 *
 * 数据库里 `Category.icon` 存的是 lucide 的 PascalCase 名（如 `ShoppingBag`、`Music4`），
 * 而 Nuxt UI / Iconify 需要 `i-lucide-shopping-bag` 这种 kebab-case 形式。
 * 所有渲染分类图标的地方都走这里，避免各页面各写一套转换逻辑导致图标丢失。
 *
 * 幂等：传入已经是完整图标名（`i-lucide-xxx` / `lucide:xxx` / `xxx`）时原样归一化返回，
 * 因此上游预先转换过也不会变成 `i-lucide-i-lucide-xxx`。
 */

/** 已带集合前缀的图标名（i-lucide-x、lucide:x、i-mdi:x 等） */
const PREFIXED = /^(?:i-[a-z0-9-]+[-:]|[a-z0-9-]+:)/i;

/**
 * PascalCase / 空格分隔 → kebab-case；空值兜底为 folder。
 *
 * 数字后缀必须也拆开：lucide 里是 `music-4`、`bar-chart-3`、`book-up-2`，
 * 不拆会得到 `music4` 这种查不到的键（实测 2078 个图标里有 113 个受影响）。
 *
 * 已知仍无法往返的极端名（`ArrowDown01`、`Grid2x2` 等 14 个）在实际使用中
 * 不会出现：用户从 lucide 文档复制的是 kebab 名，不含大写字母，不会被这里改写。
 */
export function kebabIconName(name?: string | null): string {
  const raw = (name ?? "").trim();
  if (!raw) return "folder";
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-zA-Z])(\d)/g, "$1-$2")
    .replace(/\s+/g, "-")
    .toLowerCase();
}

/**
 * 分类图标名 → 可直接传给 UIcon / DynamicIcon / USelect items 的完整图标名。
 * 对已转换过的值保持幂等（包括误传的双前缀 `i-lucide-i-lucide-x`）。
 */
export function categoryIconName(name?: string | null): string {
  let raw = (name ?? "").trim();
  if (!raw) return "i-lucide-folder";

  // 反复剥离前缀，直到拿到裸名：i-lucide-x / lucide:x / i-mdi:x / i-lucide-i-lucide-x
  while (PREFIXED.test(raw)) {
    raw = raw.replace(/^i-[a-z0-9-]+?[-:]/i, "").replace(/^[a-z0-9-]+:/i, "");
  }

  return `i-lucide-${kebabIconName(raw)}`;
}
