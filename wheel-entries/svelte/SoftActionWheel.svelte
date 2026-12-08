/**
 * Svelte 入口 — SoftActionWheel.svelte
 *
 * 与 Vue / React 版共享同一个框架无关核心（SoftActionWheelEngine.js + motion-runtime.ts）。
 * DOM 只在 onMount 内访问；onDestroy 清理 RAF / 观察器 / 监听器。
 *
 * 依赖：npm install svelte
 */
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { SoftActionWheelEngine } from "../SoftActionWheelEngine.js";
  import {
    mountSoftActionWheel,
    registerSoftActionWheelEngine,
    type SoftActionWheelHandle,
  } from "../motion-runtime";

  registerSoftActionWheelEngine(SoftActionWheelEngine);

  export let height = 960;
  export let reducedMotion: boolean | undefined = undefined;

  let host: HTMLDivElement;
  let handle: SoftActionWheelHandle | null = null;

  function onAction(event: Event) {
    const detail = (event as CustomEvent<{ action: string }>).detail;
    if (detail?.action) {
      // Svelte 5 用 createEventDispatcher 已弃用；这里沿用 on:radialMenuAction 语义
      dispatch("radialMenuAction", detail);
    }
  }

  // svelte 5 兼容：createEventDispatcher 仍可用
  import { createEventDispatcher } from "svelte";
  const dispatch = createEventDispatcher<{ radialMenuAction: { action: string } }>();

  onMount(() => {
    host.addEventListener("radial-menu-action", onAction);
    handle = mountSoftActionWheel(host, { height, reducedMotion });
  });

  $: if (handle) handle.update({ height, reducedMotion });

  onDestroy(() => {
    host?.removeEventListener("radial-menu-action", onAction);
    handle?.destroy();
    handle = null;
  });

  /** 以编程方式开关 */
  export function toggle(open?: boolean) {
    handle?.engine.toggle(open ?? true);
  }
</script>

<div bind:this={host} style="position:relative;width:100%;overflow:hidden;height:{height}px" />
