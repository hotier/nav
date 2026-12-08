/**
 * SoftActionWheelEngine.d.ts — 引擎与运行时类型声明。
 */

export interface SoftActionWheelOptions {
  height?: number;
  reducedMotion?: boolean;
}

export type SoftActionWheelActionKey =
  | "mail"
  | "photos"
  | "notifications"
  | "messages"
  | "calendar"
  | "compose";

export interface SoftActionWheelActionData {
  key: SoftActionWheelActionKey;
  label: string;
  color: string;
  shape: string;
}

export interface SoftActionWheelActionDetail {
  action: SoftActionWheelActionKey;
}

export interface RadialMenuActionEvent extends CustomEvent<SoftActionWheelActionDetail> {
  type: "radial-menu-action";
}

export interface ToggleOptions {
  /** 打开后要聚焦的项索引；-1 表示不聚焦任何项 */
  focusItem?: number;
  /** 关闭后是否把焦点还给中央按钮 */
  restoreFocus?: boolean;
}

export interface SoftActionWheelEngineInstance {
  readonly reducedMotion: boolean;
  toggle(open?: boolean, opts?: ToggleOptions): void;
  layout(): void;
  setOptions(next?: SoftActionWheelOptions): void;
  whenReady(callback: () => void): void;
  destroy(): void;
}

export interface SoftActionWheelHandle {
  engine: SoftActionWheelEngineInstance;
  update(next?: SoftActionWheelOptions): void;
  destroy(): void;
}

export declare const RADIAL_MENU_ACTIONS: readonly SoftActionWheelActionData[];

export declare class SoftActionWheelEngine implements SoftActionWheelEngineInstance {
  constructor(host: HTMLElement, options?: SoftActionWheelOptions);
  readonly reducedMotion: boolean;
  toggle(open?: boolean, opts?: ToggleOptions): void;
  layout(): void;
  setOptions(next?: SoftActionWheelOptions): void;
  whenReady(callback: () => void): void;
  destroy(): void;
}

export declare function registerSoftActionWheelEngine(
  ctor: new (host: HTMLElement, options?: SoftActionWheelOptions) => SoftActionWheelEngineInstance,
): void;

export declare function mountSoftActionWheel(
  host: HTMLElement,
  options?: SoftActionWheelOptions,
): SoftActionWheelHandle | null;

export interface SoftActionWheelElement extends HTMLElement {
  toggle?(open?: boolean): void;
}
