/**
 * Vanilla 入口 — soft-action-wheel.js
 *
 * 无框架：直接给一个容器元素即可。与 Vue / React 版共享同一个核心。
 *
 * 用法：
 *   import { createSoftActionWheel } from "./soft-action-wheel.js";
 *   const wheel = createSoftActionWheel(document.querySelector("#wheel"), { height: 720 });
 *   wheel.on("radial-menu-action", (detail) => console.log(detail.action));
 *   wheel.toggle(true);
 *   wheel.destroy();
 *
 * 依赖：无（核心文件同目录）
 */
import { SoftActionWheelEngine } from "../SoftActionWheelEngine.js";
import {
  mountSoftActionWheel,
  registerSoftActionWheelEngine,
  type SoftActionWheelHandle,
  type SoftActionWheelOptions,
} from "../motion-runtime";

registerSoftActionWheelEngine(SoftActionWheelEngine);

export interface SoftActionWheelController {
  /** 打开 / 关闭 / 切换 */
  toggle(open?: boolean): void;
  /** 重新计算舞台缩放 */
  layout(): void;
  /** 更新选项（不重建实例） */
  setOptions(next?: SoftActionWheelOptions): void;
  /** 订阅动作事件，返回取消订阅函数 */
  on(type: "radial-menu-action", listener: (detail: { action: string }) => void): () => void;
  /** 首次绘制后回调 */
  whenReady(callback: () => void): void;
  /** 卸载：取消 RAF、断开观察器、移除监听 */
  destroy(): void;
}

export function createSoftActionWheel(
  host: HTMLElement,
  options: SoftActionWheelOptions = {},
): SoftActionWheelController {
  if (!host) throw new Error("createSoftActionWheel: host element is required");

  let handle: SoftActionWheelHandle | null = mountSoftActionWheel(host, options);
  const listeners = new Set<(detail: { action: string }) => void>();

  const onNative = (event: Event) => {
    const detail = (event as CustomEvent<{ action: string }>).detail;
    if (detail?.action) listeners.forEach((fn) => fn(detail));
  };
  host.addEventListener("radial-menu-action", onNative);

  return {
    toggle(open) {
      handle?.engine.toggle(open ?? true);
    },
    layout() {
      handle?.engine.layout();
    },
    setOptions(next = {}) {
      handle?.update(next);
    },
    on(_type, listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    whenReady(callback) {
      handle?.engine.whenReady(callback);
    },
    destroy() {
      host.removeEventListener("radial-menu-action", onNative);
      listeners.clear();
      handle?.destroy();
      handle = null;
    },
  };
}

export { SoftActionWheelEngine, registerSoftActionWheelEngine };
export type { SoftActionWheelOptions };
