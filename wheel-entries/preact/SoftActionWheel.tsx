/**
 * Preact 入口 — SoftActionWheel.tsx
 *
 * 与 Vue / React 版共享同一个框架无关核心。DOM 只在 useEffect 内访问；
 * 卸载时清理 RAF / 观察器 / 监听器。
 *
 * 依赖：npm install preact
 */
import { useEffect, useRef } from "preact/hooks";
import type { JSX } from "preact";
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

export function SoftActionWheel({
  height = 960,
  reducedMotion,
  onRadialMenuAction,
  class: className,
}: SoftActionWheelProps): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<SoftActionWheelHandle | null>(null);
  const actionRef = useRef(onRadialMenuAction);
  actionRef.current = onRadialMenuAction;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const onAction = (event: Event) => {
      const detail = (event as CustomEvent<{ action: string }>).detail;
      if (detail?.action) actionRef.current?.(detail);
    };

    host.addEventListener("radial-menu-action", onAction);
    handleRef.current = mountSoftActionWheel(host, { height, reducedMotion });

    return () => {
      host.removeEventListener("radial-menu-action", onAction);
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  useEffect(() => {
    handleRef.current?.update({ height, reducedMotion });
  }, [height, reducedMotion]);

  return (
    <div
      ref={hostRef}
      class={className}
      style={{ position: "relative", width: "100%", height: `${height}px`, overflow: "hidden" }}
    />
  );
}

export default SoftActionWheel;
