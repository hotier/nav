<template>
  <span
    class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium leading-none"
    :class="colorClass"
  >
    <UIcon v-if="icon" :name="icon" class="h-3 w-3 shrink-0" />
    <slot />
  </span>
</template>

<script setup lang="ts">
/**
 * 统一徽标：淡色底 + 同色文字 + 胶囊圆角 + 小字。
 * 与仪表盘卡片标签同一套观感，全局替换零散的 UBadge subtle。
 */
type BadgeColor =
  | "primary"
  | "success"
  | "warning"
  | "error"
  | "danger"
  | "info"
  | "neutral"
  | "violet";

const props = withDefaults(
  defineProps<{
    color?: BadgeColor;
    icon?: string;
  }>(),
  { color: "neutral", icon: undefined },
);

const MAP: Record<BadgeColor, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  error: "bg-danger/10 text-danger",
  danger: "bg-danger/10 text-danger",
  info: "bg-info/10 text-info",
  neutral: "bg-muted text-muted-foreground",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
};

const colorClass = computed(() => MAP[props.color] ?? MAP.neutral);
</script>
