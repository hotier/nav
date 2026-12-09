import { requireSession } from "~~/server/utils/session";
import { recognizeUrl } from "~~/server/utils/recognize-url";
import { defineApiHandler, fail } from "~~/server/utils/api";

export default defineApiHandler(async (event) => {
  await requireSession(event);

  const { url } = await readBody<{ url?: string }>(event);
  if (!url) return fail(event, 400, "URL不能为空");

  try {
    new URL(url);
  } catch {
    return fail(event, 400, "无效的URL格式");
  }

  // 保存自动识别 与 手动识别 共用同一链路：完整兜底（本地 -> Microlink -> Jina）。
  // 是否请求由前端按「必填/待识别项是否为空」决定，服务端不区分调用来源。
  const meta = await recognizeUrl(url);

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
