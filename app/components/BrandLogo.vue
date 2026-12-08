<template>
  <span
    class="flex shrink-0 items-center justify-center font-bold text-white font-display select-none"
    :class="sizeClass"
    :style="{ backgroundImage: 'linear-gradient(135deg, #3b82f6 0%, #0ea5e9 50%, #06b6d4 100%)' }"
  >
    <slot>ON</slot>
  </span>
</template>

<script setup lang="ts">
/**
 * 全站统一品牌 Logo 方块：固定渐变（与 favicon / icon.svg 完全一致：
 * #3b82f6 → #0ea5e9 → #06b6d4），不随主题色变化，保证页面 logo 与浏览器标签图标一致。
 * 通过 size 控制尺寸；文字默认 "ON"，可 slot 覆盖。
 */
const props = withDefaults(defineProps<{ size?: "sm" | "md" | "lg" | "xl" }>(), { size: "md" });

const SIZE_MAP = {
  sm: "h-7 w-7 text-[10px] rounded-lg",
  md: "h-8 w-8 text-[11px] rounded-lg",
  lg: "h-10 w-10 text-sm rounded-xl",
  xl: "h-16 w-16 text-lg rounded-2xl",
} as const;

const sizeClass = computed(() => SIZE_MAP[props.size]);
</script>
