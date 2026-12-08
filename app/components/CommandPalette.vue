<template>
  <MorphModal v-model:open="open" :ui="{ content: 'max-w-xl p-0 overflow-hidden' }">
    <template #content>
      <UCommandPalette
        v-model:search-term="cmdQuery"
        :groups="groups"
        :close="false"
        placeholder="搜索链接或页面…"
        :fuse="{ fuseOptions: { keys: ['label', 'description', 'keywords'] } }"
        :ui="{
          viewport: 'p-1.5',
          group: 'p-1',
          label: 'px-2.5 pt-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70',
          item: 'gap-3 px-2.5 py-2.5 rounded-lg',
          itemLabel: 'font-medium',
          itemDescription: 'text-xs text-muted-foreground/80',
        }"
      >
        <template #item-trailing="{ item }">
          <UIcon
            v-if="item.onSelect"
            name="i-lucide-arrow-up-right"
            class="size-3.5 text-muted-foreground/50 group-data-[highlighted]:text-primary"
          />
        </template>

        <template #empty>
          <div class="px-4 py-8 text-center text-sm text-muted-foreground">没有匹配的结果</div>
        </template>
      </UCommandPalette>
    </template>
  </MorphModal>
</template>

<script setup lang="ts">
import type { CommandPaletteGroup, CommandPaletteItem } from "@nuxt/ui";
import type { Category, Link as LinkType, SessionUser } from "~~/shared/types";

/**
 * 命令面板（Ctrl+K）。
 *
 * 只保留两组，与侧栏搜索框的职责清晰分开：
 *   - 链接：快速打开某个书签
 *   - 前往：跳转到页面
 *
 * 分类跳转已由侧栏导航与首页 ?sort= 筛选覆盖，
 * 主题切换已由账号菜单覆盖，故不再重复列出。
 */
const open = useState("command-palette-open", () => false);
/** 面板输入框绑定值：空→只显示最近3条；非空→全量搜索 */
const cmdQuery = ref("");
const requestFetch = useRequestFetch();
const router = useRouter();
/** 最近使用的链接（localStorage），决定「最近使用」组的排序 */
const { record: recordRecent, pickRecent } = useRecentLinks();

const { data: nav } = useQuery({
  key: qk.nav(),
  query: () =>
    withFallback(
      requestFetch<{ user: SessionUser | null; categories: Category[] }>("/api/nav"),
      { user: null, categories: [] as Category[] },
    ),
});

const { data: linkData } = useQuery({
  key: qk.homeLinks(),
  query: () =>
    withFallback(
      requestFetch<{ data: LinkType[]; total: number }>("/api/links?page=1&pageSize=1000&sort=recent"),
      { data: [] as LinkType[], total: 0 },
    ),
});

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function close() {
  open.value = false;
}

function go(to: string) {
  close();
  router.push(to);
}

const groups = computed<CommandPaletteGroup[]>(() => {
  const user = nav.value?.user ?? null;
  const links = linkData.value?.data ?? [];
  const result: CommandPaletteGroup[] = [];

  if (links.length) {
    // 默认只展示最近使用的 3 条；一旦输入搜索词，则在全量链接里搜（内置模糊过滤）
    const searching = cmdQuery.value.trim().length > 0;
    const recentIds = new Set(pickRecent(links, (l) => l.id).map((l) => l.id));
    // 搜索态：最近使用置顶 + 其余全部；空闲态：只留最近 3 条
    const displayLinks = searching
      ? [...links.filter((l) => recentIds.has(l.id)), ...links.filter((l) => !recentIds.has(l.id))]
      : links.filter((l) => recentIds.has(l.id));

    result.push({
      id: "links",
      label: "最近使用",
      items: displayLinks.map<CommandPaletteItem>((link) => ({
        label: link.title,
        // 副文本显示描述简介；无描述时回退域名
        description: link.description || hostOf(link.url),
        // 搜索隐藏字段：把简介+完整 URL 纳入匹配（不渲染，仅供 Fuse 检索）
        keywords: [link.description, link.url].filter(Boolean).join(" "),
        // 左侧图标：优先真实 favicon，缺失时回退通用链接图标
        icon: link.favicon ? undefined : "i-lucide-link-2",
        avatar: link.favicon
          ? { src: link.favicon.startsWith("https://faviconsnap.com/") ? link.favicon : proxyImageUrl(link.favicon), alt: link.title }
          : undefined,
        onSelect: () => {
          recordRecent(link.id);
          close();
          window.open(link.url, "_blank", "noopener,noreferrer");
        },
      })),
    });
  }

  // 前往：只保留三条最常用入口；未登录只给「登录」
  const pages: CommandPaletteItem[] = user
    ? [
        { label: "管理后台", icon: "i-lucide-layout-dashboard", onSelect: () => go("/dashboard") },
        { label: "链接管理", icon: "i-lucide-link-2", onSelect: () => go("/dashboard/links") },
        { label: "分类管理", icon: "i-lucide-folder-open", onSelect: () => go("/dashboard/categories") },
      ]
    : [{ label: "登录", icon: "i-lucide-log-in", onSelect: () => go("/login") }];

  result.push({ id: "pages", label: "前往", items: pages });
  return result;
});

function onKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    open.value = !open.value;
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>
