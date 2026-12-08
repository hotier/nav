/**
 * 图标搜索接口。
 *
 * 支持三种查询：
 *   - 英文/前缀：`music`、`chart`、`arrow-up`
 *   - PascalCase：`Music4`、`BarChart3`
 *   - **中文**：`音乐`、`数据库`、`图表`
 *
 * 返回 lucide 图标全集里匹配的 kebab 名（最多 120 条），
 * 数据源是构建期就装好的 `@iconify-json/lucide`，不发起任何外部请求。
 */
import lucideIcons from "@iconify-json/lucide/icons.json";
import { defineApiHandler } from "~~/server/utils/api";
import { ICON_ZH } from "~~/server/utils/icon-zh";

/** 单次最多返回多少条 */
const MAX_RESULTS = 120;

/** 中文关键词是否命中该图标 */
function matchesZh(kebab: string, keyword: string): boolean {
  const aliases = ICON_ZH[kebab];
  if (!aliases) return false;
  return aliases.some((alias) => alias.includes(keyword) || keyword.includes(alias));
}

export default defineApiHandler((event) => {
  const query = getQuery(event);
  const raw = typeof query.q === "string" ? query.q.trim() : "";

  if (!raw) {
    const allNames = Object.keys(lucideIcons.icons);
    return { data: allNames.slice(0, MAX_RESULTS), total: allNames.length, zh: false };
  }

  // 是否含中日韩字符 → 走中文别名检索
  const isZh = /[\u4e00-\u9fa5]/.test(raw);

  if (isZh) {
    const allNames = Object.keys(lucideIcons.icons);
    const hits: string[] = [];
    for (const name of allNames) {
      if (matchesZh(name, raw)) {
        hits.push(name);
        if (hits.length >= MAX_RESULTS) break;
      }
    }
    return { data: hits, total: hits.length, zh: true };
  }

  // 英文：统一转 kebab（支持 PascalCase / 空格 / 带前缀写法）
  const keyword = raw
    .replace(/^i-lucide[-:]/i, "")
    .replace(/^lucide[-:]/i, "")
    .replace(/[\s_]+/g, "-")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([a-zA-Z])(\d)/g, "$1-$2")
    .toLowerCase();

  const allNames = Object.keys(lucideIcons.icons);

  // 前缀匹配优先，其次包含匹配
  const prefix: string[] = [];
  const contains: string[] = [];
  for (const name of allNames) {
    if (name.startsWith(keyword)) prefix.push(name);
    else if (name.includes(keyword)) contains.push(name);
  }

  const data = [...prefix, ...contains].slice(0, MAX_RESULTS);
  return { data, total: data.length, zh: false };
});
