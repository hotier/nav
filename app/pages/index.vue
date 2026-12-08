<template>
  <div>
    <CategorySkeleton v-if="pending" />

    <!-- 分类不存在：slug 在 nav 里找不到 -->
    <EmptyState
      v-else-if="categoryMissing"
      icon="i-lucide-folder-x"
      title="分类不存在"
      description="该分类可能已被删除或改为私有"
      fill
    >
      <UButton variant="soft" color="neutral" icon="i-lucide-arrow-left" @click="clearCategory">
        返回全部书签
      </UButton>
    </EmptyState>

    <EmptyState
      v-else-if="visibleLinks.length === 0"
      icon="i-lucide-bookmark"
      :title="user ? '还没有书签' : '还没有书签'"
      :description="user ? '点击右下角按钮开始添加' : '登录后可以添加和管理书签'"
      fill
    >
      <UButton v-if="user" icon="i-lucide-plus" @click="openCreate">新增链接</UButton>
      <UButton v-else to="/login" icon="i-lucide-log-in">前往登录</UButton>
    </EmptyState>

    <EmptyState
      v-else-if="filtered.length === 0"
      icon="i-lucide-search-x"
      :title="isSearching ? '没有匹配的链接' : (activeCategory ? '该分类暂无链接' : '当前列表没有链接')"
      :description="isSearching ? '按 Enter 走服务端全量搜索' : ''"
      fill
    />

    <LinksGrid
      v-else
      :links="filtered"
      :categories="categories"
      :is-admin="isAdmin"
      :search-query="liveQuery"
      :view="view"
    />

    <!-- 子分类：仅在分类筛选态展示，作为下钻入口 -->
    <div v-if="activeCategory?.children?.length" class="mt-8">
      <h3 class="mb-3 text-sm font-medium text-muted-foreground">子分类</h3>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="child in activeCategory.children"
          :key="child.id"
          :to="child.slug ? `/?sort=${child.slug}` : '/'"
          class="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"
        >
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-primary">
            <DynamicIcon :name="child.icon || 'Folder'" class-name="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <p class="truncate font-medium text-foreground">{{ child.name }}</p>
            <p class="text-xs text-muted-foreground">{{ child._count?.links || 0 }} 个链接</p>
          </div>
        </NuxtLink>
      </div>
    </div>

    <!--
      右下角柔光环形菜单（锚定模式）：中心圆点开后六项收拢成环。
      始终渲染（匿名也显示），需登录的动作点击时引导登录。
    -->
    <SoftActionWheel
      anchor
      :center-size="56"
      :offset-right="68"
      :offset-bottom="68"
      :actions="wheelActions"
      @radial-menu-action="onWheelAction"
    />

    <!-- 新增链接弹窗：与后台同一个 LinkForm，行为保持一致 -->
    <MorphModal v-model:open="formOpen" title="新增链接" :ui="{ content: 'max-w-2xl' }">
      <template #body>
        <LinkForm
          :categories="writableCategories"
          :is-submitting="submitting"
          submit-label="创建链接"
          @submit="handleCreate"
          @cancel="formOpen = false"
        />
      </template>
    </MorphModal>
  </div>
</template>

<script setup lang="ts">
import type { Category, Link as LinkType, LinkFormData, SessionUser } from "~~/shared/types";
import type { WheelAction } from "~/components/SoftActionWheel.vue";

const route = useRoute();
const router = useRouter();
const requestFetch = useRequestFetch();
const toast = useAppToast();
const queryCache = useQueryCache();
const { notify } = useDataSync();
/** 命令面板开关（与 CommandPalette 共用同一个 state key，Ctrl+K 同源） */
const paletteOpen = useState("command-palette-open", () => false);

/**
 * 首页 = 书签列表 + 可选的分类筛选。
 *
 * 分类不再单独占一条路由：`/?sort=<slug>` 复用同一份数据、同一套 UI，
 * 避免 index 与 category/[slug] 两处重复维护（此前两页功能长期不一致）。
 */
const { data: nav } = useQuery({
  key: qk.nav(),
  query: () =>
    withFallback(
      requestFetch<{ user: SessionUser | null; categories: Category[] }>("/api/nav"),
      { user: null, categories: [] },
    ),
});

const { data: linkData, status } = useQuery({
  key: qk.homeLinks(),
  query: () =>
    withFallback(
      requestFetch<{ data: LinkType[]; total: number }>("/api/links?page=1&pageSize=1000&sort=recent"),
      { data: [], total: 0 },
    ),
});
const pending = computed(() => status.value === "pending");

const user = computed(() => nav.value?.user ?? null);
const isAdmin = computed(() => user.value?.role === "admin");
const categories = computed<Category[]>(() => nav.value?.categories ?? []);
const links = computed<LinkType[]>(() => linkData.value?.data ?? []);

/** 当前筛选的分类 slug（来自 ?sort=） */
const activeSlug = computed(() => {
  const raw = route.query.sort;
  return typeof raw === "string" ? raw : "";
});

function findCategoryBySlug(slug: string, list: Category[]): Category | undefined {
  for (const cat of list) {
    if (cat.slug === slug) return cat;
    if (cat.children?.length) {
      const found = findCategoryBySlug(slug, cat.children);
      if (found) return found;
    }
  }
  return undefined;
}

/** 当前分类对象；slug 为空或找不到时为 undefined */
const activeCategory = computed(() =>
  activeSlug.value ? findCategoryBySlug(activeSlug.value, categories.value) : undefined,
);

/** nav 已加载、带了 slug、但找不到对应分类 → 显示「分类不存在」 */
const categoryMissing = computed(
  () => Boolean(activeSlug.value) && nav.value !== null && nav.value !== undefined && !activeCategory.value,
);

/** 分类内的链接（无筛选时就是全部） */
const categoryLinks = computed<LinkType[]>(() => {
  const cat = activeCategory.value;
  if (!cat) return links.value;
  return links.value.filter((link) => link.categoryId === cat.id);
});

/** 当前视图实际展示的链接（分类过滤后的全集） */
const visibleLinks = computed(() => categoryLinks.value);

const { query: liveQuery } = useLiveSearch();
/** 是否有生效的即时搜索词 */
const isSearching = computed(() => liveQuery.value.trim().length > 0);
const filtered = computed(() => {
  const q = liveQuery.value.trim();
  // 搜索默认跨全部链接，不受当前分类限制；无搜索词时按分类视图展示
  if (q) return links.value.filter((link) => matchLink(link, q));
  return visibleLinks.value;
});

/** 标题跟随分类联动（浏览器标签页可读） */
useHead(() => ({
  title: activeCategory.value ? activeCategory.value.name : "首页",
}));

function clearCategory() {
  router.push("/");
}

/**
 * 可写分类（用于新增链接的下拉）。
 *
 * 规则与 server/utils/permissions.ts 的 assertCanAddLinkToCategory 对齐：
 *   - 管理员：任意分类
 *   - 普通用户：公开且未隐藏的分类，或自己创建的分类
 * 服务端会二次校验，这里只是不把明显写不进去的分类摆出来。
 */
const writableCategories = computed<Array<Pick<Category, "id" | "name" | "icon">>>(() => {
  const current = user.value;
  if (!current) return [];
  const admin = current.role === "admin";
  const out: Array<Pick<Category, "id" | "name" | "icon">> = [];

  for (const parent of categories.value) {
    const children = parent.children ?? [];
    const candidates = [
      {
        id: parent.id,
        name: parent.name,
        icon: parent.icon,
        isPublic: parent.isPublic,
        isHidden: parent.isHidden,
        userId: parent.userId,
      },
      ...children.map((child) => ({
        id: child.id,
        name: `${parent.name} / ${child.name}`,
        icon: child.icon,
        isPublic: child.isPublic,
        isHidden: child.isHidden,
        userId: child.userId,
      })),
    ];
    for (const cat of candidates) {
      const writable = admin || (cat.isPublic && !cat.isHidden) || cat.userId === current.id;
      if (writable) out.push({ id: cat.id, name: cat.name, icon: cat.icon });
    }
  }
  return out;
});

const view = useState<"card" | "compact">("links-view", () => "card");
onMounted(() => {
  if (localStorage.getItem("links-view") === "compact") view.value = "compact";
});

async function toggleView() {
  const next = view.value === "card" ? "compact" : "card";
  const doc = document as Document & {
    startViewTransition?: (cb: () => void | Promise<void>) => { ready: Promise<void>; finished: Promise<void> };
  };

  // 支持 View Transitions 的浏览器：平滑 FLIP 变形过渡；否则直接切换
  if (typeof doc.startViewTransition === "function") {
    document.documentElement.classList.add("vt-active");
    const transition = doc.startViewTransition(async () => {
      view.value = next;
      // 等一帧，确保 Vue 把新布局刷到 DOM 后再让浏览器截取「新状态」
      await nextTick();
    });
    try {
      await transition.finished;
    } catch {
      /* 过渡被中断（快速连点）忽略 */
    } finally {
      document.documentElement.classList.remove("vt-active");
    }
  } else {
    view.value = next;
  }
  localStorage.setItem("links-view", view.value);
}

const formOpen = ref(false);
const submitting = ref(false);

function openCreate() {
  formOpen.value = true;
}

/**
 * 环形菜单的动作（黑色细线图形），顺时针：
 * 搜索 → 布局 → 添加新链接 → 回到顶部 → 管理后台 → 回到首页
 */
const wheelActions: WheelAction[] = [
  {
    key: "search",
    label: "搜索",
    shape:
      '<circle cx="43" cy="43" r="23" fill="none" stroke="#000" stroke-width="10"/><path d="M60 60 84 84" fill="none" stroke="#000" stroke-width="11" stroke-linecap="round"/>',
  },
  {
    key: "view",
    label: "布局",
    shape:
      '<rect x="18" y="16" width="28" height="28" rx="6" fill="none" stroke="#000" stroke-width="10"/><rect x="54" y="16" width="28" height="28" rx="6" fill="none" stroke="#000" stroke-width="10"/><rect x="18" y="52" width="28" height="28" rx="6" fill="none" stroke="#000" stroke-width="10"/><rect x="54" y="52" width="28" height="28" rx="6" fill="none" stroke="#000" stroke-width="10"/>',
  },
  {
    key: "new-link",
    label: "添加新链接",
    shape:
      '<path d="M50 22V78M22 50H78" fill="none" stroke="#000" stroke-width="11" stroke-linecap="round"/>',
  },
  {
    key: "to-top",
    label: "回到顶部",
    shape:
      '<path d="M50 82V26" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"/><path d="M26 48 50 24 74 48" fill="none" stroke="#000" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    key: "dashboard",
    label: "管理后台",
    shape:
      '<path d="M18 60V26Q18 18 26 18H42" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M82 40V74Q82 82 74 82H58" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><circle cx="50" cy="34" r="10"/><path d="M30 76Q30 58 50 58T70 76" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    key: "home",
    label: "回到首页",
    shape:
      '<path d="M50 12 88 44H78V84H60V60H40V84H22V44H12Z"/>',
  },
];

/** 需登录动作的拦截：匿名时仅 toast 提示，不跳转 */
function requireLogin(): boolean {
  if (user.value) return false;
  toast.loginRequired();
  return true;
}

/** 环形菜单动作分发 */
function onWheelAction(detail: { action: string }) {
  switch (detail.action) {
    case "search":
      // 呼出 Ctrl+K 那个命令面板，而不是跳转搜索页
      paletteOpen.value = true;
      break;
    case "view":
      toggleView();
      break;
    case "new-link":
      if (requireLogin()) break;
      openCreate();
      break;
    case "to-top":
      window.scrollTo({ top: 0, behavior: "smooth" });
      break;
    case "dashboard":
      if (requireLogin()) break;
      navigateTo("/dashboard");
      break;
    case "home":
      clearCategory();
      break;
    default:
      break;
  }
}

function errorMessage(error: unknown, fallback: string): string {
  return (error as { data?: { error?: string } })?.data?.error || fallback;
}

async function handleCreate(data: LinkFormData) {
  submitting.value = true;
  const tempId = `optimistic-${Date.now()}`;
  const now = new Date().toISOString();
  const cat = writableCategories.value.find((c) => c.id === data.categoryId);
  const tempRow: LinkType = {
    id: tempId,
    title: data.title || data.url,
    url: data.url,
    altUrl: data.altUrl || null,
    description: data.description || null,
    favicon: data.favicon || null,
    categoryId: data.categoryId,
    userId: user.value?.id ?? "",
    isPrivate: data.isPrivate,
    isHidden: false,
    isPinned: data.isPinned ?? false,
    sortOrder: -1,
    status: "active",
    createdAt: now,
    updatedAt: now,
    category: cat ? { id: cat.id, name: cat.name, icon: cat.icon ?? null } : undefined,
  };
  // 乐观：先插入临时行（置顶优先，非置顶追加）
  queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.homeLinks(), (old) => {
    if (!old) return { data: [tempRow], total: 1 };
    return { ...old, data: [tempRow, ...old.data], total: old.total + 1 };
  });
  formOpen.value = false;

  try {
    const created = await $fetch<LinkType>("/api/links", { method: "POST", body: data });
    // 用真实行替换临时行
    queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.homeLinks(), (old) => {
      if (!old) return old as never;
      return {
        ...old,
        data: old.data.map((l) => (l.id === tempId ? { ...created, category: created.category ?? tempRow.category } : l)),
      };
    });
    toast.success("链接已创建");
    // 分类计数 / 统计变化：失效 nav + dashboard 根
    await queryCache.invalidateQueries({ key: ["nav"] });
    await queryCache.invalidateQueries({ key: ["dashboard"] });
    notify("Link");
  } catch (error) {
    // 失败移除临时行
    queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.homeLinks(), (old) => {
      if (!old) return old as never;
      return { ...old, data: old.data.filter((l) => l.id !== tempId), total: Math.max(0, old.total - 1) };
    });
    toast.error(errorMessage(error, "创建失败"));
  } finally {
    submitting.value = false;
  }
}
</script>
