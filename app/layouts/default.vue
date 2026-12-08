<template>
  <div class="min-h-screen bg-background transition-colors duration-300">
    <!--
      无顶栏布局：侧栏 + 内容。
      搜索、视图切换、账号菜单都下沉到「侧栏底部」与「右下角环形菜单」，
      页面顶部完全留给内容。
    -->
    <div class="flex min-h-screen">
      <!-- 侧栏：桌面端固定 208px -->
      <aside class="sticky top-0 hidden h-screen w-52 shrink-0 flex-col overflow-y-auto border-r border-border bg-card px-3 py-4 lg:flex">
        <!-- 品牌 -->
        <NuxtLink to="/" class="flex items-center gap-2.5 px-2 pb-4">
          <BrandLogo size="md" class="shadow-md shadow-primary/20" />
          <span class="truncate text-base font-bold text-foreground font-display">OneNav</span>
        </NuxtLink>

        <!-- 搜索框：输入即时过滤当前列表，回车走服务端全量搜索 -->
        <div class="px-1">
          <UInput
            ref="searchRef"
            v-model="searchQuery"
            icon="i-lucide-search"
            placeholder="搜索书签…"
            class="w-full h-9 rounded-lg"
            @keydown.enter="submitSearch"
          >
            <template #trailing>
              <UKbd v-if="!searchQuery" size="sm">/</UKbd>
              <UButton
                v-else
                variant="link"
                color="neutral"
                size="xs"
                icon="i-lucide-x"
                square
                aria-label="清空搜索"
                :ui="{ base: 'p-0' }"
                @click="searchQuery = ''"
              />
            </template>
          </UInput>
        </div>

        <!-- 分类导航 -->
        <nav class="mt-2 space-y-0.5">
          <NavItem to="/" label="全部链接" icon="i-lucide-house" :active="isHome" />
          <div v-for="category in categories" :key="category.id">
            <NavItem
              v-if="category.slug"
              :to="`/?sort=${category.slug}`"
              :label="category.name"
              :icon="categoryIconName(category.icon)"
              :active="activeSlug === category.slug"
            />
            <div v-if="category.children?.length" class="ml-3 mt-0.5 space-y-0.5">
              <NavItem
                v-for="child in category.children"
                v-show="child.slug"
                :key="child.id"
                :to="`/?sort=${child.slug}`"
                :label="child.name"
                :icon="categoryIconName(child.icon)"
                :active="activeSlug === child.slug"
              />
            </div>
          </div>
        </nav>

        <!-- 底部：账号菜单（游客与登录态 UI 一致，仅权限受限） -->
        <div class="mt-auto border-t border-border/60 pt-3">
          <AccountMenu :user="user" @sign-out="signOut" />
        </div>
      </aside>

      <!-- 内容区：窄屏无侧栏，底部留出 FAB 空间 -->
      <main class="flex min-w-0 flex-1 flex-col px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7">
        <!-- 移动端品牌条（无侧栏时补一个身份锚点） -->
        <div class="mb-4 flex items-center justify-between lg:hidden">
          <NuxtLink to="/" class="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span class="text-sm font-bold text-foreground font-display">OneNav</span>
          </NuxtLink>
          <div class="flex items-center gap-1.5">
            <AccountMenu :user="user" @sign-out="signOut" />
          </div>
        </div>

        <div class="flex-1">
          <slot />
        </div>

      </main>
    </div>

    <CommandPalette />
  </div>
</template>

<script setup lang="ts">
import type { Category, SessionUser } from "~~/shared/types";

const route = useRoute();
const router = useRouter();
const requestFetch = useRequestFetch();
const { clearIdentityCaches } = useIdentityCache();
const { fetch: refreshUserSession, user: sessionUser } = useUserSession();

const { data: nav } = useQuery({
  key: qk.nav(),
  query: () =>
    withFallback(
      requestFetch<{ user: SessionUser | null; categories: Category[] }>("/api/nav"),
      { user: null, categories: [] },
    ),
});

// 登录态与 dashboard layout 保持同一主来源（useUserSession cookie 反射），
// nav.user 作为兜底；避免切回前台时 nav 缓存短暂为空而误显示为游客。
const user = computed<SessionUser | null>(
  () => (sessionUser.value as SessionUser | null) ?? nav.value?.user ?? null,
);
const categories = computed<Category[]>(() => nav.value?.categories ?? []);
/** 当前分类筛选（/?sort=slug）；分类不单独占路由 */
const activeSlug = computed(() => {
  const raw = route.query.sort;
  return typeof raw === "string" ? raw : "";
});
const isHome = computed(() => route.path === "/" && !activeSlug.value);

/** 侧栏搜索框：与首页列表共享同一个 state，输入即时过滤 */
const { query: searchQuery } = useLiveSearch();

/** 回车：走服务端全量搜索 */
function submitSearch() {
  const keyword = searchQuery.value.trim();
  if (!keyword) return;
  router.push({ path: "/search", query: { q: keyword } });
}

/** 斜杠聚焦搜索框（与命令面板的 Ctrl+K 互补） */
const searchRef = ref<{ inputRef?: HTMLInputElement } | null>(null);

function handleKeydown(e: KeyboardEvent) {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement as HTMLElement | null;
  if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
  if (el?.isContentEditable) return;
  e.preventDefault();
  searchRef.value?.inputRef?.focus();
}

onMounted(() => window.addEventListener("keydown", handleKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", handleKeydown));

async function signOut() {
  try {
    await $fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // 服务端已失效也继续清理本地状态
  }
  // 登出后立即同步清空身份敏感缓存（nav/session/account/users），再触发重取，
  // 避免左下角或页面短暂仍显示上一个已退出账号的信息。
  await refreshUserSession();
  await clearIdentityCaches();
  // 前台退出：留在公开页面即可，不强制跳登录页；仅在需要时回到首页（原地不重复导航）
  if (route.path !== "/") router.push("/");
}
</script>
