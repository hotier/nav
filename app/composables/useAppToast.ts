import { h, reactive, watch } from "vue";
import type { Toast } from "@nuxt/ui/composables/useToast";
import ToastUndoRow from "~/components/ToastUndoRow.vue";
import { UNDO_WINDOW_MS } from "~/utils/toast";

/** 撤销类 toast 的可选参数 */
interface UndoToastOptions {
  /** 自动消失时长（ms），默认 {@link UNDO_WINDOW_MS} */
  duration?: number;
  /** 左侧图标，默认 check */
  icon?: string;
  /**
   * 在倒计时结束前主动关闭 toast（点 × / 滑动关闭）时触发。
   *
   * 语义：提前关闭 = 放弃撤销 = 立即确认执行。
   * 倒计时自然走完导致的关闭不会触发这里（此时操作已提交）。
   */
  onDismiss?: () => void;
}

/**
 * 统一 toast 入口。
 *
 * 两种用法并存：
 *   - 语义快捷方法：`toast.success("已保存")` / `toast.error("失败")` / `toast.info(...)`
 *   - 原生对象形式：`toast.add({ title, color, icon, ... })`（与 Nuxt UI 的 useToast 一致）
 *
 * 全站只走这一层，保证位置（右上）、时长、图标语义一致；
 * 需要自定义字段时仍可传完整对象，不用为了一个 icon 退回 useToast。
 *
 * `withUndo` 是「操作 + 撤销」的唯一入口：撤销按钮直接长在 toast 里，
 * 不再额外渲染一条独立的撤销条，避免同一件事出现两个提示区。
 */
export function useAppToast() {
  const toast = useToast();

  return {
    add(options: Partial<Toast>) {
      return toast.add(options);
    },
    success(title: string) {
      return toast.add({ title, icon: "i-lucide-check" });
    },
    error(title: string) {
      return toast.add({ title, color: "error", icon: "i-lucide-circle-alert" });
    },
    info(title: string) {
      return toast.add({ title, icon: "i-lucide-info" });
    },
    warning(title: string) {
      return toast.add({ title, color: "warning", icon: "i-lucide-triangle-alert" });
    },

    /**
     * 「需要登录」提示：文字与「去登录」按钮同一行。
     * 用于游客点击需登录功能时的引导。
     */
    loginRequired(title = "请先登录", redirect = "/login") {
      const handle = toast.add({
        // 标题留空，把「文字 + 按钮」都放进 description 渲染成一行，避免标题/按钮分两行
        title: "",
        icon: "i-lucide-log-in",
        duration: 5000,
        close: true,
        description: () =>
          h(
            "div",
            { class: "flex items-center gap-3" },
            [
              h("span", { class: "text-sm text-foreground" }, title),
              h(
                "button",
                {
                  type: "button",
                  class:
                    "shrink-0 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20",
                  onClick: () => {
                    toast.remove(handle.id);
                    navigateTo(redirect);
                  },
                },
                "去登录",
              ),
            ],
          ),
      });
      return handle;
    },

    /**
     * 带「撤销」按钮的 toast。
     *
     * 布局：标题在上；下方一行左侧是实时倒计时，右侧是「图标 + 撤销」按钮。
     *
     * 时间口径：
     *   - toast 的 `duration` 与倒计时的 `durationMs` 传的是同一个值
     *   - 倒计时用毫秒精度（不取整到秒），因此进度条归零的那一刻倒计时也归零
     *   - 悬停暂停通过 `pauseState` 与进度条同步冻结
     *
     * 「提前关闭」语义：
     *   倒计时结束前用户主动关掉 toast（× / 滑动）→ 视为放弃撤销 → 立即确认执行。
     *   实现上通过监听 toast 从列表移除的时机 + 当时的剩余时间来判定，
     *   因为 Nuxt UI 的 Toaster 已经接管了 `update:open`，外部拿不到关闭事件。
     *
     * @param title   操作结果描述，如「已删除 3 个链接」
     * @param onUndo  点击撤销时执行的回调（可 async）
     */
    withUndo(title: string, onUndo: () => unknown, options: UndoToastOptions = {}) {
      const duration = options.duration ?? UNDO_WINDOW_MS;

      // 与 toast 底部进度条共享：paused 由 toast 的 pause/resume 驱动，
      // remaining 由 ToastUndoRow 每帧通过 `tick` 事件回写，用于判断关闭时是否还剩时间。
      const state = reactive({ paused: false });
      let remainingMs = duration;

      /** 已撤销或已确认，避免重复触发 */
      let settled = false;

      const handle = toast.add({
        title,
        // toast 不向 description 传 props，把时长/回调/共享状态烘焙进组件实例
        description: () =>
          h(ToastUndoRow, {
            durationMs: duration,
            pauseState: state,
            onTick: (value: number) => {
              remainingMs = value;
            },
            onUndo: () => {
              if (settled) return;
              settled = true;
              removeSelf();
              return onUndo();
            },
          }),
        icon: options.icon ?? "i-lucide-check",
        duration,
        close: true,
        onPause: () => {
          state.paused = true;
        },
        onResume: () => {
          state.paused = false;
        },
      });

      const toastId = handle.id;

      function removeSelf() {
        toast.remove(toastId);
      }

      // 监听自己从列表里消失：若当时倒计时还有剩余 → 用户提前关闭 → 立即确认
      const stop = watch(
        () => toast.toasts.value.some((t) => t.id === toastId),
        (exists) => {
          if (exists) return;
          stop();
          if (settled) return;
          settled = true;
          // 自然走完时 remaining 已归零；提前关闭时仍 > 0
          if (remainingMs > 150) options.onDismiss?.();
        },
        { flush: "post" },
      );

      return handle;
    },
  };
}
