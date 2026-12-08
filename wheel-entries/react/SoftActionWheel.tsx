/**
 * React 入口 — SoftActionWheel.tsx
 *
 * 与 Vue 版共享同一个框架无关核心（SoftActionWheelEngine.js + motion-runtime.ts）。
 * DOM 只在 useEffect 内访问；卸载时清理 RAF / 观察器 / 监听器。
 *
 * 依赖：npm install react react-dom
 */
import { useEffect, useRef } from "react";
import { SoftActionWheelEngine } from "../SoftActionWheelEngine.js";
import {
  mountSoftActionWheel,
  registerSoftActionWheelEngine,
  type SoftActionWheelHandle,
  type SoftActionWheelOptions,
} from "../motion-runtime";

registerSoftActionWheelEngine(SoftActionWheelEngine);

export interface SoftActionWheelProps extends SoftActionWheelOptions {
  /** 动作被选中时触发（已自动关闭并归还焦点） */
  onRadialMenuAction?: (detail: { action: string }) => void;
  className?: string;
}

export function SoftActionWheel({
  height = 960,
  reducedMotion,
  onRadialMenuAction,
  className,
}: SoftActionWheelProps) {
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
      className={className}
      style={{ position: "relative", width: "100%", height: `${height}px`, overflow: "hidden" }}
    />
  );
}

export default SoftActionWheel;
