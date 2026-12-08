<template>
  <div class="mt-2 flex items-end justify-between gap-3">
    <span class="text-xs tabular-nums text-muted-foreground">
      {{ displaySeconds > 0 ? `${displaySeconds} 秒内可撤销` : "已过期" }}
    </span>
    <UButton
      size="xs"
      variant="soft"
      color="neutral"
      icon="i-lucide-undo-2"
      class="shrink-0"
      :disabled="expired"
      @click="onClick"
    >
      撤销
    </UButton>
  </div>
</template>

<script setup lang="ts">
import { UNDO_WINDOW_MS } from "~/utils/toast";

/**
 * toast 内的撤销行：左侧实时倒计时，右侧「图标 + 撤销」按钮。
 *
 * 时间口径与 toast 底部进度条完全一致：
 *   - 同一个 `durationMs`（由 `withUndo` 同时传给 toast.duration 与这里）
 *   - 毫秒精度倒数，不做「取整到秒」的近似，所以进度条归零时这里也归零
 *   - 悬停暂停共享 `pauseState`，进度条静止时倒计时同步静止
 *
 * 为什么不直接用 toast 的 `actions`：
 * Nuxt UI 把 actions 放在 `wrapper`（`w-0 flex-1`）里，容器宽度为 0，
 * `w-full` / `justify-end` 都失效，按钮会溢出到左侧。
 * 这里把整行塞进 description，布局完全可控。
 */
interface PauseState {
  paused: boolean;
}

const props = withDefaults(
  defineProps<{
    /** 总时长（ms），必须与 toast.duration 相同 */
    durationMs?: number;
    onUndo?: () => unknown;
    /** 与 toast 进度条共享的暂停状态（悬停时 true） */
    pauseState?: PauseState;
  }>(),
  {
    durationMs: UNDO_WINDOW_MS,
    onUndo: () => () => {},
    pauseState: () => ({ paused: false }),
  },
);

/** 剩余毫秒回写给父级：toast 被关闭时用这个值判断是否属于「提前关闭」 */
const emit = defineEmits<{ tick: [remaining: number] }>();

const toast = useAppToast();

const totalMs = computed(() => Math.max(1, props.durationMs));
const remaining = ref(totalMs.value);

let rafId = 0;
let lastTick = 0;

function tick(now: number) {
  if (!lastTick) lastTick = now;
  const delta = now - lastTick;
  lastTick = now;

  // 悬停时进度条静止，倒计时也一起冻结
  if (!props.pauseState.paused) {
    remaining.value = Math.max(0, remaining.value - delta);
    emit("tick", remaining.value);
  }

  if (remaining.value > 0) rafId = requestAnimationFrame(tick);
  else lastTick = 0;
}

onMounted(() => {
  emit("tick", remaining.value);
  rafId = requestAnimationFrame(tick);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
});

/** 归零即过期：进度条走完，撤销按钮同步失效 */
const expired = computed(() => remaining.value <= 0);

/** 向上取整，与进度条「还剩多少」的直觉一致（0.x 秒仍显示 1） */
const displaySeconds = computed(() => Math.ceil(remaining.value / 1000));

function onClick() {
  if (expired.value) return;

  void Promise.resolve()
    .then(() => props.onUndo?.())
    .catch(() => {
      toast.add({
        title: "撤销失败",
        color: "error",
        icon: "i-lucide-circle-alert",
      });
    });
}
</script>
