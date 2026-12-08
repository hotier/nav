/**
 * SoftActionWheel.vue — 柔光环形菜单（支持「整屏舞台」与「右下角锚定」两种模式）
 *
 * 用法 A：整屏舞台（默认）
 *   <SoftActionWheel />
 *
 * 用法 B：右下角锚定，作为 FAB 使用
 *   <SoftActionWheel anchor :actions="homeActions" @radial-menu-action="onAction" />
 */
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { SoftActionWheelEngine } from "./SoftActionWheelEngine.js";
import {
  mountSoftActionWheel,
  registerSoftActionWheelEngine,
  type SoftActionWheelHandle,
} from "./motion-runtime";

// 把框架无关核心注入运行时（幂等，多实例共享同一个构造函数）
registerSoftActionWheelEngine(SoftActionWheelEngine);

export interface WheelAction {
  key: string;
  label: string;
  color?: string;
  shape: string;
}

interface Props {
  /** 场景高度（px），默认 960；锚定模式下忽略 */
  height?: number;
  /** 覆盖系统 prefers-reduced-motion */
  reducedMotion?: boolean;
  /** 锚定模式：把菜单缩成右下角一枚按钮（不再铺满整屏） */
  anchor?: boolean;
  /** 锚定模式下的中心按钮直径（px），默认 64 */
  centerSize?: number;
  /** 距右下角偏移（px），默认 24 / 24 */
  offsetRight?: number;
  offsetBottom?: number;
  /** 自定义动作列表；默认使用内置六项 */
  actions?: WheelAction[];
}

const props = withDefaults(defineProps<Props>(), {
  height: 960,
  reducedMotion: undefined,
  anchor: false,
  centerSize: 64,
  offsetRight: 24,
  offsetBottom: 24,
  actions: undefined,
});

/** 动作选中事件：detail.action 为动作键 */
const emit = defineEmits<{
  "radial-menu-action": [detail: { action: string }];
}>();

const hostRef = ref<HTMLElement | null>(null);
const glassRef = ref<HTMLElement | null>(null);
let handle: SoftActionWheelHandle | null = null;
let glass: { destroy: () => void; ready?: Promise<unknown> } | null = null;

/** 环形菜单展开时隐藏玻璃壳，收起时显示 */
const wheelOpen = ref(false);

function onAction(event: Event) {
  const detail = (event as CustomEvent<{ action: string }>).detail;
  if (detail?.action) emit("radial-menu-action", detail);
}

/** 玻璃圆点击 → 展开环形菜单（转发给引擎中心按钮的 toggle） */
function onGlassClick() {
  handle?.engine.toggle(true);
}

function onToggleEvent(e: Event) {
  const d = (e as CustomEvent<{ open: boolean }>).detail;
  if (!d) return;
  wheelOpen.value = d.open;
  // 收起态：玻璃壳盖在中心按钮上，隐藏引擎本体；展开态：露回引擎中心（× 关闭按钮）
  const center = hostRef.value?.querySelector?.(".rm-center") as HTMLElement | null;
  if (center) center.style.opacity = d.open ? "1" : "0";
}

async function mountGlass() {
  if (!props.anchor || !glassRef.value) return;
  try {
    const { LiquidGlass } = await import("apple-liquid-glass-webgl");
    if (!LiquidGlass.isSupported()) return;
    glass = new LiquidGlass(glassRef.value, {
      shape: "circle",
      tint: 0.12,
      frost: 0.12,
      material: { refraction: 55, body: 0.6, absorption: 0.5, dispersion: 1.3, rim: 0.3, reflection: 0.4 },
    }) as unknown as { destroy: () => void; ready?: Promise<unknown> };
  } catch (err) {
    console.warn("[SoftActionWheel] 玻璃壳初始化失败，回退 CSS：", err);
  }
}

function engineOptions() {
  return {
    height: props.height,
    reducedMotion: props.reducedMotion,
    actions: props.actions,
    anchor: props.anchor
      ? {
          centerSize: props.centerSize,
          offsetRight: props.offsetRight,
          offsetBottom: props.offsetBottom,
        }
      : undefined,
  };
}

onMounted(() => {
  const host = hostRef.value;
  if (!host) return;

  host.addEventListener("radial-menu-action", onAction);
  handle = mountSoftActionWheel(host, engineOptions());

  // 监听引擎开合事件（引擎在 root 上派发，冒泡到 host）
  host.addEventListener("radial-menu-toggle", onToggleEvent);
  // 引擎的中心按钮本体透明化：视觉完全交给玻璃壳（收起态）
  const center = host.querySelector?.(".rm-center") as HTMLElement | null;
  if (center) center.style.opacity = "0";

  mountGlass();
});

watch(
  () => [props.height, props.reducedMotion] as const,
  ([height, reducedMotion]) => {
    handle?.update({ height, reducedMotion });
  },
);

onBeforeUnmount(() => {
  hostRef.value?.removeEventListener("radial-menu-action", onAction);
  hostRef.value?.removeEventListener("radial-menu-toggle", onToggleEvent);
  glass?.destroy();
  glass = null;
  handle?.destroy();
  handle = null;
});

defineExpose({
  /** 以编程方式开关菜单 */
  toggle: (open?: boolean) => handle?.engine.toggle(open ?? true),
  /** 重新计算舞台缩放 */
  layout: () => handle?.engine.layout(),
});
</script>

<template>
  <!-- 锚定模式：容器只占中心按钮大小，舞台由引擎绝对定位溢出展开 -->
  <div
    v-if="anchor"
    class="saw-anchor"
    :style="{ width: `${centerSize}px`, height: `${centerSize}px` }"
  >
    <div ref="hostRef" class="saw-host-anchor" />
    <!-- 液态玻璃外壳：收起态覆盖在引擎中心按钮上；点击展开环形菜单 -->
    <div
      v-show="!wheelOpen"
      ref="glassRef"
      class="saw-glass"
      :style="{
        width: `${centerSize}px`,
        height: `${centerSize}px`,
        right: `${offsetRight}px`,
        bottom: `${offsetBottom}px`,
      }"
      role="button"
      aria-label="展开操作菜单"
      @click="onGlassClick"
    >
      <!-- 与引擎展开态的 + 保持一致：两条圆角 bar（非字体字符） -->
      <span class="saw-glass-plus" aria-hidden="true">
        <i class="saw-bar saw-bar-h" />
        <i class="saw-bar saw-bar-v" />
      </span>
    </div>
  </div>
  <div v-else ref="hostRef" class="saw-host" :style="{ height: `${height}px` }" />
</template>

<style scoped>
.saw-host {
  position: relative;
  width: 100%;
  overflow: hidden;
}

.saw-anchor {
  position: fixed;
  z-index: 60;
  /* 位置偏移由引擎写在 .rm-root 上（right/bottom），这里贴住视口即可 */
  right: 0;
  bottom: 0;
  /* 让展开的环形不被裁切，也不拦截页面点击 */
  pointer-events: none;
}

.saw-host-anchor {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* 液态玻璃外壳：固定右下，形状交给 CSS，折射由 WebGL 画在其后 */
.saw-glass {
  position: fixed;
  z-index: 61;
  border-radius: 50%;
  cursor: pointer;
  display: grid;
  place-items: center;
  pointer-events: auto;
  /* 无玻璃时的观感兜底（WebGL 不可用） */
  background: radial-gradient(120% 120% at 32% 22%, rgba(255, 255, 255, 0.9), rgba(232, 238, 248, 0.7));
  border: 1px solid #d4d8e0;
  box-shadow: none;
}

.saw-glass-plus {
  position: relative;
  width: 17px;
  height: 17px;
  pointer-events: none;
}
.saw-bar {
  position: absolute;
  left: 0;
  top: 50%;
  width: 17px;
  height: 3.5px;
  margin-top: -1.75px;
  border-radius: 2px;
  background: #030403;
}
.saw-bar-v {
  transform: rotate(90deg);
}

/* 只有真实按钮接收指针事件 */
.saw-host-anchor :deep(.rm-center),
.saw-host-anchor :deep(.rm-item) {
  pointer-events: auto;
}
</style>
