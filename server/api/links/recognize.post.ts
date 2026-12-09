import { requireSession } from "~~/server/utils/session";
import { recognizeUrl } from "~~/server/utils/recognize-url";
import { defineApiHandler, fail } from "~~/server/utils/api";

export default defineApiHandler(async (event) => {
  await requireSession(event);

  const { url, providers } = await readBody<{ url?: string; providers?: boolean }>(event);
  if (!url) return fail(event, 400, "URL不能为空");

  try {
    new URL(url);
  } catch {
    return fail(event, 400, "无效的URL格式");
  }

  // providers 默认 true（手动识别走完整兜底链）；保存时的后台自动识别传 false，
  // 只用本地抓取 + 域名兜底，避免拖长保存响应/消耗第三方配额。
  const meta = await recognizeUrl(url, { providers: providers !== false });

  // 只有抓到真实标题才算识别成功；仅拿到域名兜底（isFallback）时标题为空，
  // 不应作为成功回填。前端据 isFallback 决定是否用域名占位。
  if (!meta.title) {
    return {
      ...meta,
      isFallback: true,
      title: "",
    };
  }
  return meta;
});
