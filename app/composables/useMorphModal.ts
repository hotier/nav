import { onBeforeUnmount, watch, type Ref } from "vue";

/**
 * useMorphModal —— 弹窗「从触发按钮处长大 / 收回触发按钮」动画
 *
 * 设计：
 *   - 不改 Nuxt UI / Reka 的定位与逻辑，仅在弹窗打开/关闭时用 Web Animations API
 *     在 DialogContent 上叠加一段 morph 动画。
 *   - 进场：从触发元素中心点、scale≈0.18 放大到目标位置（transform-origin 指向触发点）。
 *   - 退场：反向缩回触发点。**为让退场动画可见，本 composable 接管关闭**：
 *     调用 close() 时先播 leave 动画，播完才真正把 open 置 false。
 *
 * 用法：
 *   const triggerEl = ref<HTMLElement|null>(null);
 *   const open = ref(false);
 *   const morph = useMorphModal(open, () => triggerEl.value);
 *   function openWith(e) { triggerEl.value = e.currentTarget; open.value = true; }
 *   function close() { morph.close(); }   // 关闭请走 morph.close()，不要直接 open=false
 */

interface Options {
  enterDuration?: number;
  leaveDuration?: number;
  fromScale?: number;
  easing?: string;
}

function originPercent(content: DOMRect, trigger: DOMRect): { x: number; y: number } {
  const cx = trigger.left + trigger.width / 2;
  const cy = trigger.top + trigger.height / 2;
  const x = content.width ? ((cx - content.left) / content.width) * 100 : 50;
  const y = content.height ? ((cy - content.top) / content.height) * 100 : 50;
  return { x, y };
}

/** 触发源：元素，或点击时的坐标快照（元素可能已消失，如已收起的下拉菜单项） */
export type MorphTrigger = HTMLElement | DOMRect | null | undefined;

export function useMorphModal(
  open: Ref<boolean>,
  getTrigger: () => MorphTrigger,
  options: Options = {},
) {
  const {
    enterDuration = 260,
    leaveDuration = 210,
    fromScale = 0.18,
    easing = "cubic-bezier(0.22, 1, 0.36, 1)",
  } = options;

  let activeAnim: Animation | null = null;
  let closing = false;

  function contentEl(): HTMLElement | null {
    return document.querySelector("[role=dialog]") as HTMLElement | null;
  }

  function stop() {
    activeAnim?.cancel();
    activeAnim = null;
  }

  function triggerRect(): DOMRect | null {
    const t = getTrigger();
    if (!t) return null;
    // DOMRect 快照：宽高可能都很小，但坐标有效
    if (typeof DOMRect !== "undefined" && t instanceof DOMRect) return t;
    const el = t as HTMLElement;
    if (!el.isConnected) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  }

  function setOrigin(content: HTMLElement) {
    const rect = triggerRect();
    let ox = 50;
    let oy = 50;
    if (rect) {
      const o = originPercent(content.getBoundingClientRect(), rect);
      ox = o.x;
      oy = o.y;
    }
    content.style.transformOrigin = `${ox}% ${oy}%`;
  }

  function runEnter() {
    const content = contentEl();
    if (!content) return;
    setOrigin(content);
    content.style.animation = "none";
    stop();
    activeAnim = content.animate(
      [
        { transform: `scale(${fromScale})`, opacity: 0 },
        { transform: "scale(1)", opacity: 1 },
      ],
      { duration: enterDuration, easing, fill: "both" },
    );
    activeAnim.onfinish = () => {
      if (activeAnim) content.style.transformOrigin = "";
    };
  }

  /** 关闭：先播退场动画，动画结束后再真正 open=false */
  function close() {
    if (!open.value || closing) return;
    const content = contentEl();
    if (!content) {
      open.value = false;
      return;
    }
    closing = true;
    setOrigin(content);
    stop();
    activeAnim = content.animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: `scale(${fromScale})`, opacity: 0 },
      ],
      { duration: leaveDuration, easing, fill: "both" },
    );
    activeAnim.onfinish = () => {
      closing = false;
      open.value = false;
    };
  }

  watch(open, async (isOpen, prev) => {
    if (isOpen && !prev) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      runEnter();
    }
  });

  onBeforeUnmount(stop);

  return { close, replay: runEnter };
}
