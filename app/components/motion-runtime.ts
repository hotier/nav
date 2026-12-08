/**
 * motion-runtime.ts — 实例生命周期绑定（框架无关）。
 *
 * 各框架入口只调用这里的 mount / update / destroy 三个函数：
 *   - mount   : DOM 就绪后创建引擎，注册 ResizeObserver 与选项 MutationObserver
 *   - update  : 选项变化时透传给引擎（不重建实例、不重置状态）
 *   - destroy : 取消 RAF / ready 帧，断开观察器，移除所有监听
 *
 * 不访问 window / document 的模块顶层，全部延迟到 mount 内执行，
 * 因此可在 SSR 环境下安全 import。
 */

export interface SoftActionWheelAnchorOptions {
  /** 中心按钮直径（px），默认 64 */
  centerSize?: number;
  offsetRight?: number;
  offsetBottom?: number;
}

export interface SoftActionWheelActionConfig {
  key: string;
  label: string;
  color?: string;
  shape: string;
}

export interface SoftActionWheelOptions {
  /** 场景高度（px），默认 960。锚定模式下忽略。 */
  height?: number;
  /** 覆盖系统 prefers-reduced-motion：true 强制简化，false 强制完整动画。 */
  reducedMotion?: boolean;
  /** 锚定模式：缩成右下角一枚按钮，点击展开环形 */
  anchor?: SoftActionWheelAnchorOptions;
  /** 自定义动作列表；不传则使用内置六项 */
  actions?: SoftActionWheelActionConfig[];
}

export interface SoftActionWheelAction {
  key: string;
  label: string;
  color: string;
  shape: string;
}

export interface SoftActionWheelDetail {
  action: SoftActionWheelAction["key"];
}

export interface SoftActionWheelEngineLike {
  toggle(open: boolean, opts?: { focusItem?: number; restoreFocus?: boolean }): void;
  layout(): void;
  setOptions(next?: SoftActionWheelOptions): void;
  whenReady(callback: () => void): void;
  destroy(): void;
  readonly reducedMotion: boolean;
}

export interface SoftActionWheelHandle {
  engine: SoftActionWheelEngineLike;
  update(next?: SoftActionWheelOptions): void;
  destroy(): void;
}

type EngineCtor = new (
  host: HTMLElement,
  options?: SoftActionWheelOptions,
) => SoftActionWheelEngineLike;

/** 由各框架入口注入引擎构造函数（避免在 .ts 里直接 import .js 造成类型噪音） */
let EngineRef: EngineCtor | null = null;

export function registerSoftActionWheelEngine(ctor: EngineCtor): void {
  EngineRef = ctor;
}/**
 * 挂载一个柔光环形菜单实例。
 * 必须在 DOM 已插入文档后调用（框架 onMounted / useEffect / onMount）。
 */
export function mountSoftActionWheel(
  host: HTMLElement,
  options: SoftActionWheelOptions = {},
): SoftActionWheelHandle | null {
  if (typeof window === "undefined") return null;
  if (!EngineRef) {
    console.warn("[SoftActionWheel] engine not registered; call registerSoftActionWheelEngine first");
    return null;
  }

  const engine = new EngineRef(host, options);

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => engine.layout())
      : null;
  resizeObserver?.observe(host);

  let readyRaf = 0;
  const onReady = () => {
    readyRaf = 0;
    engine.layout();
  };
  readyRaf = requestAnimationFrame(onReady);

  let lastOptions: SoftActionWheelOptions = { ...options };
  let destroyed = false;

  const update = (next: SoftActionWheelOptions = {}) => {
    if (destroyed) return;
    lastOptions = { ...lastOptions, ...next };
    engine.setOptions(lastOptions);
    engine.layout();
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    if (readyRaf) cancelAnimationFrame(readyRaf);
    resizeObserver?.disconnect();
    engine.destroy();
  };

  return { engine, update, destroy };
}
