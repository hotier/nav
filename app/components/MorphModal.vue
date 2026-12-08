<script setup lang="ts">
/**
 * MorphModal —— 带「从触发位置长大 / 收回触发位置」动画的弹窗
 *
 * 封装 UModal + useMorphModal：
 *   - 打开时自动从「最近一次被点击的元素」位置放大展开；
 *   - 关闭（× / 遮罩 / Esc / 调 close）时缩回该位置后再卸载。
 *   - 对外 API 与 UModal 基本一致（透传 props / slots）。
 *
 * 用法：
 *   <MorphModal v-model:open="open" title="新增链接" :ui="{ content: 'max-w-2xl' }">
 *     <template #body>...</template>
 *   </MorphModal>
 *
 * 触发源自动捕获：组件内部全局监听 pointerdown，记录最后点击元素作为 morph 起点。
 * 如某次打开不想用点击元素，可传 trigger 属性显式指定 selector/元素。
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useMorphModal } from "~/composables/useMorphModal";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    /** 打开状态，双向绑定 */
    open?: boolean;
    /** 显式指定触发源（selector 或元素）；缺省用最近点击元素 */
    trigger?: string | HTMLElement;
  }>(),
  { open: false, trigger: undefined },
);
const emit = defineEmits<{ "update:open": [boolean] }>();

const innerOpen = ref(props.open);
/** 最近一次点击元素的坐标快照（元素可能随即消失，如收起的下拉菜单项，故存 rect） */
let lastClickRect: DOMRect | null = null;
let lastClicked: HTMLElement | null = null;

function onDocPointerDown(e: Event) {
  // 只在弹窗关闭态记录触发源：弹窗已打开后，内部任何点击（下拉、按钮等）
  // 都不应改写「收起源」，否则关闭动画会从错误位置收缩。
  if (innerOpen.value) return;

  const t = e.target as HTMLElement | null;
  if (!t) return;
  // 忽略落在弹层浮层上的点击：弹窗本体（dialog）以及 teleport 到 body 的下拉/菜单/
  // 浮动面板（listbox/menu/popover/select 等）。这些不是「打开弹窗的触发按钮」，
  // 记录它们会污染 morph 起点（典型：弹窗内点开分类下拉后关闭弹窗，收缩路径错乱）。
  if (
    t.closest(
      "[role=dialog],[role=listbox],[role=menu],[role=menuitem],[role=option],[data-popper],[data-reka-popper-content-wrapper],[data-radix-popper-content-wrapper]",
    )
  ) {
    return;
  }
  lastClicked = t;
  lastClickRect = t.getBoundingClientRect();
}

function isVisible(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function resolveTrigger(): HTMLElement | DOMRect | null {
  if (typeof props.trigger === "string") return document.querySelector(props.trigger) as HTMLElement | null;
  if (props.trigger instanceof HTMLElement) return props.trigger;

  const t = lastClicked;
  // 普通按钮/卡片：元素仍可见 → 用它
  if (t && isVisible(t)) return t;

  // 下拉菜单项：点开后菜单收起、元素消失/rect 归零。此时优先用所在表格行 <tr>（可见），
  // 否则用点击时的坐标快照（菜单项位置，就在触发按钮附近）。
  if (t) {
    const row = t.closest("tr") as HTMLElement | null;
    if (row && isVisible(row)) return row;
  }
  return lastClickRect;
}

const morph = useMorphModal(innerOpen, resolveTrigger);

// 外部 open 变化 → 同步内部；内部关闭动画结束 → 通知外部
watch(
  () => props.open,
  (v) => {
    if (v && !innerOpen.value) innerOpen.value = true;
    else if (!v && innerOpen.value) morph.close();
  },
);

// 内部 open 变化回传外部
watch(innerOpen, (v) => {
  if (v !== props.open) emit("update:open", v);
});

// UModal 想关闭（× / 遮罩 / Esc）→ 走 morph.close() 播缩回动画
function onUpdateOpen(v: boolean) {
  if (v) innerOpen.value = true;
  else morph.close();
}

onMounted(() => document.addEventListener("pointerdown", onDocPointerDown, true));
onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocPointerDown, true));

defineExpose({ close: () => morph.close() });
</script>

<template>
  <UModal v-bind="$attrs" :open="innerOpen" @update:open="onUpdateOpen">
    <template v-for="(_, name) in $slots" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps ?? {}" />
    </template>
  </UModal>
</template>
