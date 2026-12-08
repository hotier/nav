<template>
  <UPopover v-model:open="menuOpen" :content="{ side: 'top', align: 'start', sideOffset: 8 }">
    <!-- 触发器：头像/游客图标 + 名称 + 展开指示 -->
    <button
      type="button"
      class="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-muted/60"
      title="账号菜单"
    >
      <span class="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/12 text-[11px] font-semibold text-primary">
        <img v-if="user?.image" :src="proxyImageUrl(user.image, 64)" alt="" class="h-full w-full object-cover" >
        <UIcon v-else-if="!user" name="i-lucide-user-round" class="h-4 w-4" />
        <template v-else>{{ initials }}</template>
      </span>
      <span class="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
        {{ user ? user.name || user.email || "未命名" : "游客" }}
      </span>
      <UIcon name="i-lucide-chevrons-up-down" class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </button>

    <template #content>
      <div class="w-48 overflow-hidden">
        <!-- 头部：头像 + 名称 -->
        <div class="flex items-center gap-2.5 border-b border-border px-2.5 py-2">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/12 text-[11px] font-semibold text-primary">
            <img v-if="user?.image" :src="proxyImageUrl(user.image, 96)" alt="" class="h-full w-full object-cover" >
            <UIcon v-else-if="!user" name="i-lucide-user-round" class="h-4 w-4" />
            <template v-else>{{ initials }}</template>
          </span>
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-foreground">
              {{ user ? user.name || user.email || "未命名" : "游客" }}
            </p>
            <p class="truncate text-[11px] text-muted-foreground">
              {{ user ? (user.role === "admin" ? "管理员" : "普通用户") : "未登录" }}
            </p>
          </div>
        </div>

        <!-- 导航项 -->
        <div class="p-1">
          <button
            v-for="item in navItems"
            :key="item.key"
            type="button"
            :aria-disabled="!user"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors"
            :class="user
              ? 'text-foreground hover:bg-muted'
              : 'cursor-not-allowed text-muted-foreground/50'"
            @click="onSelect(item.to)"
          >
            <UIcon :name="item.icon" class="h-4 w-4 shrink-0" :class="user ? 'text-muted-foreground' : 'text-muted-foreground/50'" />
            <span class="flex-1 text-left">{{ item.label }}</span>
          </button>

          <!-- 主题切换：三档内联，避免再开一层菜单 -->
          <div class="mt-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-1.5">
            <UIcon name="i-lucide-sun-moon" class="h-4 w-4 shrink-0 text-muted-foreground" />
            <span class="flex-1 text-sm text-foreground">主题</span>
            <div class="flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5">
              <button
                v-for="option in themeOptions"
                :key="option.value"
                type="button"
                class="flex h-5 w-5 items-center justify-center rounded-md transition-colors"
                :class="theme === option.value
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'"
                :title="option.label"
                :aria-label="option.label"
                :aria-pressed="theme === option.value"
                @click="setTheme(option.value)"
              >
                <UIcon :name="option.icon" class="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        <!-- 已登录：退出登录；游客：去登录 -->
        <div class="border-t border-border p-1">
          <button
            v-if="user"
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-error transition-colors hover:bg-error/10"
            @click="requestSignOut"
          >
            <UIcon name="i-lucide-log-out" class="h-4 w-4 shrink-0" />
            <span class="flex-1 text-left">退出登录</span>
          </button>
          <button
            v-else
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-primary transition-colors hover:bg-primary/10"
            @click="onSelect('/login')"
          >
            <UIcon name="i-lucide-log-in" class="h-4 w-4 shrink-0" />
            <span class="flex-1 text-left">登录</span>
          </button>
        </div>
      </div>
    </template>
  </UPopover>

  <!-- 退出登录确认 -->
  <ConfirmDialog
    :open="signOutConfirmOpen"
    title="退出登录"
    confirm-label="退出登录"
    :impact="['退出后需要重新登录才能使用账号功能']"
    @update:open="(v) => { if (!v) signOutConfirmOpen = false }"
    @confirm="confirmSignOut"
  />
</template>

<script setup lang="ts">
import type { SessionUser } from "~~/shared/types";

/** user 为空表示游客（未登录）：UI 一致，仅权限受限 */
const props = withDefaults(defineProps<{ user?: SessionUser | null }>(), { user: null });
const emit = defineEmits<{ signOut: [] }>();

const router = useRouter();
const { theme, setTheme } = useTheme();
const toast = useAppToast();

const menuOpen = ref(false);
const signOutConfirmOpen = ref(false);

const initials = computed(() => {
  const source = props.user?.name || props.user?.email || "U";
  return source.trim().charAt(0).toUpperCase();
});

const navItems = [
  { key: "dashboard", label: "管理后台", icon: "i-lucide-layout-dashboard", to: "/dashboard" },
  { key: "account", label: "账户管理", icon: "i-lucide-user-round", to: "/dashboard/account" },
];

const themeOptions = [
  { value: "light" as const, label: "浅色", icon: "i-lucide-sun" },
  { value: "dark" as const, label: "深色", icon: "i-lucide-moon" },
  { value: "system" as const, label: "跟随系统", icon: "i-lucide-monitor" },
];

function onSelect(to: string) {
  // 游客点「管理后台 / 账户管理」→ 仅 toast 提示，不跳转
  if (!props.user && to !== "/login") {
    toast.loginRequired();
    return;
  }
  router.push(to);
}

function requestSignOut() {
  // 先收起账号菜单，再弹确认框
  menuOpen.value = false;
  signOutConfirmOpen.value = true;
}

function confirmSignOut() {
  signOutConfirmOpen.value = false;
  emit("signOut");
}
</script>
