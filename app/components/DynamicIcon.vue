<template>
  <UIcon :name="iconName" :class="className" />
</template>

<script setup lang="ts">
/**
 * 动态渲染分类图标（存库为 lucide PascalCase 名，如 Gamepad2）。
 * 转换逻辑统一在 `~/utils/icons`，保证与 USelect / 命令面板等处的图标名一致。
 */
const props = defineProps<{ name?: string | null; className?: string }>();

const iconName = computed(() => categoryIconName(props.name));
</script>
