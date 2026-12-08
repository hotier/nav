<template>
  <div class="min-h-screen bg-background transition-colors duration-300">
    <!--
      与前台同一套外壳：无顶栏，侧栏 + 内容。
      品牌在侧栏顶部，账号菜单（含主题切换）在侧栏底部，页面顶部完全留给内容。
    -->
    <div class="flex min-h-screen">
      <!-- 侧栏：与前台同宽同密度 -->
      <aside class="sticky top-0 hidden h-screen w-52 shrink-0 flex-col overflow-y-auto border-r border-border bg-card px-3 py-4 lg:flex">
        <!-- 品牌 -->
        <NuxtLink to="/" class="flex items-center gap-2.5 px-2 pb-1">
          <BrandLogo size="md" class="shadow-md shadow-primary/20" />
          <span class="truncate text-base font-bold text-foreground font-display">OneNav</span>
        </NuxtLink>

        <!-- 管理导航 -->
        <nav class="mt-2 space-y-0.5">
          <NuxtLink
            v-for="item in visibleItems"
            :key="item.to"
            :to="item.to"
            class="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors"
            :class="isActive(item.to)
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-primary/8 hover:text-foreground'"
          >
            <UIcon
              :name="item.icon"
              class="h-[18px] w-[18px] shrink-0"
              :class="isActive(item.to) ? 'text-primary' : 'group-hover:text-primary'"
            />
            <span class="flex-1 truncate">{{ item.label }}</span>
          </NuxtLink>
        </nav>

        <!-- 回到前台 -->
        <NuxtLink
          to="/"
          class="mt-3 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-primary/8 hover:text-foreground"
        >
          <UIcon name="i-lucide-arrow-left" class="h-[18px] w-[18px] shrink-0" />
          <span class="flex-1 truncate">回到前台</span>
        </NuxtLink>

        <!-- 底部：账号菜单（含主题切换），与前台一致 -->
        <div class="mt-auto border-t border-border/60 pt-3">
          <AccountMenu v-if="user" :user="user" @sign-out="signOut" />
          <UButton v-else to="/login" size="sm" class="w-full justify-center">登录</UButton>
        </div>
      </aside>

      <!-- 内容区：窄屏无侧栏，移动端补品牌条 -->
      <main class="flex min-w-0 flex-1 flex-col px-4 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        <!-- 移动端品牌条 + 菜单入口 -->
        <div class="mb-4 flex items-center justify-between lg:hidden">
          <NuxtLink to="/dashboard" class="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span class="text-sm font-bold text-foreground font-display">OneNav</span>
          </NuxtLink>
          <div class="flex items-center gap-1.5">
            <AccountMenu v-if="user" :user="user" @sign-out="signOut" />
            <UButton
              variant="soft"
              color="neutral"
              icon="i-lucide-menu"
              square
              aria-label="打开菜单"
              @click="mobileOpen = true"
            />
          </div>
        </div>

        <div class="flex-1">
          <slot />
        </div>
      </main>
    </div>

    <USlideover v-model:open="mobileOpen" title="管理菜单" side="right">
      <template #body>
        <nav class="space-y-1">
          <NuxtLink
            v-for="item in visibleItems"
            :key="item.to"
            :to="item.to"
            class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors"
            :class="isActive(item.to)
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
            @click="mobileOpen = false"
          >
            <UIcon :name="item.icon" class="h-4 w-4" />
            {{ item.label }}
          </NuxtLink>

          <div class="my-3 h-px bg-border" />

          <NuxtLink
            to="/"
            class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            @click="mobileOpen = false"
          >
            <UIcon name="i-lucide-arrow-left" class="h-4 w-4" />
            回到前台
          </NuxtLink>
        </nav>
      </template>
    </USlideover>

    <CommandPalette />
  </div>
</template>

<script setup lang="ts">
import type { SessionUser } from "~~/shared/types";

const route = useRoute();
const router = useRouter();
const requestFetch = useRequestFetch();
const queryCache = useQueryCache();
const toast = useAppToast();
const { user: sessionUser } = useUserSession();

// 会话用户：以 useUserSession（cookie 反射）为主来源，避免 Colada session 查询在切换/登录跳转瞬间的竞态，
// /api/auth/session 作为兜底补全字段。
const { data: sessionData } = useQuery({
  key: qk.session(),
  query: () =>
    withFallback(
      requestFetch<{ user: SessionUser | null }>("/api/auth/session"),
      { user: null },
    ),
});

const user = computed<SessionUser | null>(
  () => (sessionUser.value as SessionUser | null) ?? sessionData.value?.user ?? null,
);
const isAdmin = computed(() => user.value?.role === "admin");

const mobileOpen = ref(false);

const navItems: Array<{ to: string; label: string; icon: string; adminOnly?: boolean }> = [
  { to: "/dashboard", label: "仪表盘", icon: "i-lucide-layout-dashboard" },
  { to: "/dashboard/links", label: "链接管理", icon: "i-lucide-link-2" },
  { to: "/dashboard/categories", label: "分类管理", icon: "i-lucide-folder-open" },
  { to: "/dashboard/users", label: "用户管理", icon: "i-lucide-users", adminOnly: true },
  { to: "/dashboard/audit-logs", label: "操作日志", icon: "i-lucide-scroll-text", adminOnly: true },
  { to: "/dashboard/import-export", label: "导入导出", icon: "i-lucide-file-up" },
  { to: "/dashboard/account", label: "账户管理", icon: "i-lucide-user-round" },
  { to: "/dashboard/settings", label: "设置", icon: "i-lucide-settings-2" },
];

const visibleItems = computed(() => navItems.filter((item) => !item.adminOnly || isAdmin.value));

useHead(() => ({
  title: navItems.find((item) => route.path === item.to)?.label ?? "控制台",
}));

function isActive(to: string): boolean {
  return route.path === to;
}

async function signOut() {
  try {
    await $fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // 服务端已失效也继续清理本地状态
  }
  const { clear } = useUserSession();
  clear();
  await queryCache.invalidateQueries({ key: qk.session() });
  toast.success("已退出登录");
  router.push("/login");
}
</script>
