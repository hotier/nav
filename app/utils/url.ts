/** 客户端可用的 URL 清理（与服务端 cleanUrl 同口径，避免把服务端依赖带进浏览器包） */
export function cleanUrl(raw: string): string {
  if (!raw) return "";
  let url = raw.trim().replace(/[\u200B-\u200D\uFEFF]/g, "");
  if (!url) return "";

  // 未带协议：自动补 https://（用户可直接输入 example.com）
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url)) {
    // 兼容 //example.com 协议相对写法
    url = url.startsWith("//") ? `https:${url}` : `https://${url}`;
  }

  const protoEnd = url.indexOf("://");
  if (protoEnd !== -1) {
    const rest = url.slice(protoEnd + 3);
    const cleanedRest = rest.replace(/\/+$/, "");
    url = url.slice(0, protoEnd + 3) + cleanedRest;
  }
  return url;
}

/** 判断一个字符串是否像一个可补全的裸域名（不含协议，含点、无空格） */
export function isBareDomain(raw: string): boolean {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) return false; // 已有协议
  return /^[^\s/]+\.[^\s/]{2,}/.test(s); // 形如 example.com / example.com/path
}

/** 通过服务端 /api/favicon 代理加载外部图片 */
export function proxyImageUrl(url: string, size?: number): string {
  const base = `/api/favicon?url=${encodeURIComponent(url)}`;
  return size ? `${base}&size=${size}` : base;
}

export type HighlightPart = { text: string; match: boolean };

/** 拆分文本用于高亮：返回纯文本片段，由模板渲染 <mark>，不使用 v-html（避免 XSS） */
export function highlightParts(text: string, query?: string): HighlightPart[] {
  if (!query?.trim()) return [{ text, match: false }];
  const esc = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${esc})`, "gi");
  return text
    .split(regex)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, match: part.toLowerCase() === query.toLowerCase() }));
}
