/**
 * Solid 入口 — SoftActionWheel.tsx
 *
 * 与 Vue / React 版共享同一个框架无关核心。DOM 只在 onMount 内访问；
 * onCleanup 清理 RAF / 观察器 / 监听器。
 *
 * 依赖：npm install solid-js
 */
import { createEffect, onCleanup, onMount } from "solid-js";
import { SoftActionWheelEngine } from "../SoftActionWheelEngine.js";
import {
  mountSoftActionWheel,
  registerSoftActionWheelEngine,
  type SoftActionWheelHandle,
} from "../motion-runtime";

registerSoftActionWheelEngine(SoftActionWheelEngine);

export interface SoftActionWheelProps {
  height?: number;
  reducedMotion?: boolean;
  onRadialMenuAction?: (detail: { action: string }) => void;
  class?: string;
}

export function SoftActionWheel(props: SoftActionWheelProps) {
  // Solid 的 ref 在 JSX 里赋值，ESLint 静态分析看不到，因此用 ref 对象承载
  const hostRef: { current: HTMLDivElement | undefined } = { current: undefined };
  let handle: SoftActionWheelHandle | null = null;

  const height = () => props.height ?? 960;

  onMount(() => {
    const el = hostRef.current;
    if (!el) return;

    const onAction = (event: Event) => {
      const detail = (event as CustomEvent<{ action: string }>).detail;
      if (detail?.action) props.onRadialMenuAction?.(detail);
    };

    el.addEventListener("radial-menu-action", onAction);
    handle = mountSoftActionWheel(el, {
      height: height(),
      reducedMotion: props.reducedMotion,
    });

    onCleanup(() => {
      el.removeEventListener("radial-menu-action", onAction);
      handle?.destroy();
      handle = null;
    });
  });

  createEffect(() => {
    const h = height();
    const rm = props.reducedMotion;
    handle?.update({ height: h, reducedMotion: rm });
  });

  return (
    <div
      ref={(el) => {
        hostRef.current = el;
      }}
      class={props.class}
      style={{
        position: "relative",
        width: "100%",
        height: `${height()}px`,
        overflow: "hidden",
      }}
    />
  );
}

export default SoftActionWheel;
