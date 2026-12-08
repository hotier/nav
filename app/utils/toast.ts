/**
 * Toast 相关常量。
 *
 * 单独放一个文件，避免 `useAppToast.ts`（导入 ToastUndoRow.vue）
 * 与 `ToastUndoRow.vue`（需要时长常量）互相 import 形成循环依赖，
 * 循环依赖会让组件解析成 undefined，toast 直接不渲染。
 */

/**
 * 撤销窗口（ms）。
 *
 * 全站唯一来源：toast 的 `duration` 与撤销倒计时都取这个值，
 * 保证「进度条走完 = 撤销失效」，不存在两边时间不一致。
 */
export const UNDO_WINDOW_MS = 10_000;
