/**
 * 「最近使用的链接」本地记录。
 *
 * 用途：Ctrl+K 命令面板的「链接」组只展示最近打开的 3 条，
 * 让最常用的入口固定在顶部，而不是每次都从 78 条里翻。
 *
 * 存储：localStorage（仅浏览器，不涉及服务端）。
 * 结构：字符串数组，最近的在前，最多保留 20 条（够用且不会无限增长）。
 */

const STORAGE_KEY = "onenav-recent-links";
/** 最多保留多少条历史（面板只展示前 3 条，多留一些以便回退） */
const MAX_ENTRIES = 20;
/** 面板里展示多少条 */
export const RECENT_LINKS_LIMIT = 3;

function read(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string");
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(0, MAX_ENTRIES)));
  } catch {
    // 隐私模式 / 配额满：静默降级，不影响功能
  }
}

export function useRecentLinks() {
  const recentIds = ref<string[]>([]);

  onMounted(() => {
    recentIds.value = read();
  });

  /** 记录一次打开：置顶该 id，去重，截断 */
  function record(id: string): void {
    const next = [id, ...recentIds.value.filter((x) => x !== id)].slice(0, MAX_ENTRIES);
    recentIds.value = next;
    write(next);
  }

  /** 清空记录 */
  function clear(): void {
    recentIds.value = [];
    write([]);
  }

  /**
   * 按「最近使用优先」重排给定列表。
   *
   * 规则：
   *   - 有本地记录：命中的按记录顺序排在最前，最多 {@link RECENT_LINKS_LIMIT} 条
   *   - 无本地记录：返回列表原本的顺序（即接口默认排序）
   *
   * @param items    候选链接
   * @param getId    取 id 的函数
   * @param limit    最多返回几条，默认 {@link RECENT_LINKS_LIMIT}
   */
  function pickRecent<T>(items: T[], getId: (item: T) => string, limit = RECENT_LINKS_LIMIT): T[] {
    if (items.length === 0) return [];

    const byId = new Map(items.map((item) => [getId(item), item]));

    // 命中的历史（可能因删除/不可见而缺失，跳过）
    const hits: T[] = [];
    for (const id of recentIds.value) {
      const item = byId.get(id);
      if (!item) continue;
      hits.push(item);
      if (hits.length >= limit) break;
    }

    // 历史不足时，用默认顺序补齐
    if (hits.length < limit) {
      const used = new Set(hits.map(getId));
      for (const item of items) {
        if (used.has(getId(item))) continue;
        hits.push(item);
        if (hits.length >= limit) break;
      }
    }

    return hits;
  }

  return { recentIds, record, clear, pickRecent };
}
