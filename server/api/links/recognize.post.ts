import { requireSession } from "~~/server/utils/session";
import { recognizeUrl } from "~~/server/utils/recognize-url";
import { defineApiHandler, fail } from "~~/server/utils/api";

type Field = "title" | "description" | "favicon";
const ALL_FIELDS: Field[] = ["title", "description", "favicon"];

export default defineApiHandler(async (event) => {
  await requireSession(event);

  const { url, fields } = await readBody<{ url?: string; fields?: Field[] }>(event);
  if (!url) return fail(event, 400, "URL不能为空");

  try {
    new URL(url);
  } catch {
    return fail(event, 400, "无效的URL格式");
  }

  // 按需识别：前端只传它缺的字段，服务端只抓取/返回这些字段。
  // 不传 fields 则全取（向后兼容）。过滤非法值，空数组视为全取。
  const wanted = Array.isArray(fields)
    ? ALL_FIELDS.filter((f) => fields.includes(f))
    : ALL_FIELDS;

  // 保存自动识别 与 手动识别 共用同一链路：完整兜底（本地 -> Microlink -> Jina）。
  const meta = await recognizeUrl(url, { fields: wanted });

  // 只有抓到真实标题才算识别成功；仅拿到域名兜底（isFallback）时标题为空，
  // 不应作为成功回填。前端据 isFallback 决定是否用域名占位。
  // 仅在请求了 title 时才做此判定与 isFallback 返回。
  if (wanted.includes("title") && !meta.title) {
    return {
      ...meta,
      isFallback: true,
      title: "",
    };
  }
  return meta;
});
