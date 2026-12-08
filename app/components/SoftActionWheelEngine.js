/**
 * SoftActionWheelEngine — 框架无关的「柔光环形菜单」交互核心。
 *
 * 只操作真实 DOM：Vue / React / Svelte / Solid / Preact / Vanilla 入口共用本文件。
 * 不加载图片、字体、远程资源；所有图形为内嵌 SVG，所有材质为 CSS 渐变。
 */

/** 六个动作的完整图形数据（顺时针：Mail → Photos → Notifications → Messages → Calendar → Compose） */
export const RADIAL_MENU_ACTIONS = [
  {
    key: "mail",
    label: "Mail",
    color: "#f8f8f8",
    shape:
      '<rect x="6" y="14" width="88" height="72" rx="24"/><path d="M27 38 50 53 73 38" fill="none" stroke="var(--rm-color)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    key: "photos",
    label: "Photos",
    color: "#f8f8f8",
    shape:
      '<rect x="16" y="16" width="68" height="68" rx="16" fill="none" stroke="#000" stroke-width="11"/><circle cx="36" cy="36" r="6.5"/><path d="M18 71 30 55Q35 49 40 55L63 83H20ZM50 52 61 34Q66 27 72 34L82 49V80H73Z"/>',
  },
  {
    key: "notifications",
    label: "Notifications",
    color: "#f8f8f8",
    shape:
      '<g transform="translate(0 5) scale(1 .9)"><circle cx="50" cy="20" r="8"/><path d="M27 47Q27 24 50 24T73 47V61L80 72Q84 79 75 79H25Q16 79 20 72L27 61Z"/><path d="M38 84H62Q59 95 50 95T38 84Z"/></g>',
  },
  {
    key: "messages",
    label: "Messages",
    color: "#f8f8f8",
    shape:
      '<path d="M50 6C24 6 6 23 6 46C6 59 11 69 19 76L14 89Q12 94 20 91L36 86Q43 88 50 88C76 88 94 71 94 46C94 22 76 6 50 6Z"/>',
  },
  {
    key: "calendar",
    label: "Calendar",
    color: "#f8f8f8",
    shape:
      '<rect x="14" y="15" width="72" height="70" rx="19" fill="none" stroke="#000" stroke-width="9"/><path d="M17 34V28Q17 17 30 17H70Q83 17 83 28V34Z"/><circle cx="44" cy="44" r="3.8"/><circle cx="56" cy="44" r="3.8"/><circle cx="68" cy="44" r="3.8"/><circle cx="32" cy="56" r="3.8"/><circle cx="44" cy="56" r="3.8"/><circle cx="56" cy="56" r="3.8"/><circle cx="68" cy="56" r="3.8"/><circle cx="32" cy="68" r="3.8"/><circle cx="44" cy="68" r="3.8"/><circle cx="56" cy="68" r="3.8"/>',
  },
  {
    key: "compose",
    label: "Compose",
    color: "#f8f8f8",
    shape:
      '<g transform="translate(5 5) scale(.9)"><path d="m59 16 6-6Q74 2 82 10L88 16Q96 24 87 33L82 38Z"/><path d="M53 22 76 45 38 83Q35 86 31 86L14 88Q10 88 11 83L13 66Q13 63 16 60Z"/></g>',
  },
];

const STAGE_SIZE = 960;
const RADIUS_FAR = 450;
const RADIUS_NEAR = 224;
const ANGLE_START = -90;
const ANGLE_STEP = 60;

const SUBSTEPS = 3;
const MAX_DT = 0.032;
const OPEN_STAGGER = 0.015;

const SETTLE_POS = 0.0001;
const SETTLE_VEL = 0.002;

const SPRING_OPEN = { k: 204.0625, c: 15.5 };
const SPRING_CLOSE = { k: 820, c: 57 };

const DUR_OPACITY_OPEN = 0.1;
const DUR_OPACITY_CLOSE = 0.15;
const DUR_BLUR_OPEN = 0.15;
const DUR_BLUR_CLOSE = 0.13;
const BLUR_MAX = 24;

const STYLE_ID = "rm-soft-action-wheel-style";

const ANCHOR_CENTER_SIZE = 64;

const CSS = [
  ".rm-root{position:relative;width:100%;height:var(--rm-height,960px);background:#f1f1f1;overflow:hidden;display:grid;place-items:center;font-family:Arial,Helvetica,sans-serif;}",
  // 锚定模式：root 缩成中心按钮大小，贴在容器右下角；舞台居中放大溢出可见
  ".rm-root.rm-anchor{position:absolute;right:0;bottom:0;width:var(--rm-center-size,64px);height:var(--rm-center-size,64px);background:transparent;overflow:visible;display:block;font-family:Arial,Helvetica,sans-serif;}",
  ".rm-root.rm-anchor .rm-stage{position:absolute;left:50%;top:50%;margin-left:-480px;margin-top:-480px;}",
  ".rm-stage{position:relative;width:960px;height:960px;flex:none;transform-origin:50% 50%;will-change:transform;}",
  ".rm-surface{position:relative;border-radius:50%;background:radial-gradient(78% 52% at 50% 6%,rgba(255,255,255,.98) 0%,rgba(255,255,255,.5) 22%,rgba(255,255,255,0) 50%),radial-gradient(65% 45% at 50% 104%,rgba(255,255,255,.7) 0%,rgba(255,255,255,0) 48%),radial-gradient(150% 150% at 50% 0%,rgba(255,255,255,.1) 0%,rgba(225,234,250,.1) 45%,rgba(196,212,244,.14) 100%);backdrop-filter:blur(9px) saturate(200%) brightness(1.16);-webkit-backdrop-filter:blur(9px) saturate(200%) brightness(1.16);box-shadow:inset 0 2px 1.5px rgba(255,255,255,1),inset 0 -3px 3px rgba(255,255,255,.6),inset 0 -14px 26px rgba(110,145,205,.3),inset 0 0 0 1px rgba(255,255,255,.3),0 1px 2px rgba(60,80,120,.2),0 12px 30px rgba(60,85,130,.24),0 24px 52px rgba(60,85,130,.16);-webkit-tap-highlight-color:transparent;backface-visibility:hidden;overflow:hidden;}",
  ".rm-surface::before{content:'';position:absolute;inset:0;border-radius:50%;pointer-events:none;padding:2px;background:conic-gradient(from 205deg,rgba(255,255,255,.02) 0deg,rgba(255,255,255,1) 52deg,rgba(255,255,255,.12) 105deg,rgba(255,255,255,.03) 175deg,rgba(255,255,255,.95) 248deg,rgba(255,255,255,.08) 300deg,rgba(255,255,255,.02) 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;}",
  ".rm-surface:hover{background:radial-gradient(78% 52% at 50% 6%,rgba(255,255,255,1) 0%,rgba(255,255,255,.58) 22%,rgba(255,255,255,0) 52%),radial-gradient(65% 45% at 50% 104%,rgba(255,255,255,.78) 0%,rgba(255,255,255,0) 50%),radial-gradient(150% 150% at 50% 0%,rgba(255,255,255,.16) 0%,rgba(230,238,252,.14) 45%,rgba(200,216,246,.18) 100%);box-shadow:inset 0 2px 1.5px rgba(255,255,255,1),inset 0 -3px 3px rgba(255,255,255,.65),inset 0 -14px 26px rgba(104,140,202,.28),inset 0 0 0 1px rgba(255,255,255,.4),0 1px 2px rgba(60,80,120,.22),0 16px 36px rgba(60,85,130,.28),0 30px 60px rgba(60,85,130,.18);}",
  ".rm-surface:active{background:radial-gradient(60% 42% at 50% 10%,rgba(255,255,255,.9) 0%,rgba(255,255,255,.4) 24%,rgba(255,255,255,0) 52%),radial-gradient(150% 150% at 50% 0%,rgba(255,255,255,.08) 0%,rgba(220,230,248,.1) 45%,rgba(192,208,242,.14) 100%);box-shadow:inset 0 4px 10px rgba(90,120,175,.26),inset 0 -3px 3px rgba(255,255,255,.5),inset 0 0 0 1px rgba(255,255,255,.3),0 2px 6px rgba(60,80,120,.2);}",
  ".rm-center{position:absolute;left:383px;top:383px;width:194px;height:194px;padding:0;display:grid;place-items:center;cursor:pointer;outline:none;border-radius:50%;border:1px solid #d4d8e0;box-shadow:none;}",
  ".rm-center:focus-visible{outline:5px solid #8c9cff;outline-offset:9px;}",
  ".rm-plus{position:relative;width:60px;height:60px;transform-origin:50% 50%;will-change:transform,opacity;}",
  ".rm-bar{position:absolute;left:0;top:24px;width:60px;height:12px;border-radius:7px;background:#030403;}",
  ".rm-bar-v{transform:rotate(90deg);}",
  ".rm-item{position:absolute;left:391px;top:391px;width:178px;height:178px;padding:0;display:grid;place-items:center;cursor:pointer;outline:none;--rm-color:#f8f8f8;will-change:transform,opacity,filter;visibility:hidden;border:1px solid #d4d8e0;box-shadow:none;background:radial-gradient(120% 120% at 32% 22%,rgba(255,255,255,.55) 0%,rgba(255,255,255,.22) 40%,rgba(232,240,252,.28) 100%);backdrop-filter:blur(10px) saturate(180%);-webkit-backdrop-filter:blur(10px) saturate(180%);}",
  ".rm-item:focus-visible{outline:5px solid #626aa6;outline-offset:9px;}",
  ".rm-glyph{display:block;width:78px;height:78px;pointer-events:none;}",
  ".rm-live{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;}",
].join("");

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
const smoothstep = (u) => {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
};

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

let instanceSeq = 0;

export class SoftActionWheelEngine {
  /**
   * @param {HTMLElement} host 挂载容器
   * @param {{
   *   height?: number,
   *   reducedMotion?: boolean,
   *   anchor?: { offsetRight?: number, offsetBottom?: number, centerSize?: number },
   *   actions?: Array<{ key: string, label: string, color?: string, shape: string }>
   * }} [options]
   */
  constructor(host, options = {}) {
    if (!host) throw new Error("SoftActionWheelEngine: host element is required");
    ensureStyles();

    this._host = host;
    this._height = typeof options.height === "number" && options.height > 0 ? options.height : STAGE_SIZE;
    this._reducedMotionOption = options.reducedMotion;
    this._destroyed = false;

    this._anchor = options.anchor || null;
    this._actions = Array.isArray(options.actions) && options.actions.length
      ? options.actions
      : RADIAL_MENU_ACTIONS;

    this._open = false;
    this._target = 0;
    this._rafId = 0;
    this._lastTime = 0;
    this._pendingFocus = null;
    this._roving = 0;

    this._rotation = { position: 0, velocity: 0 };
    this._items = [];

    this._uid = `rm-${++instanceSeq}`;
    this._menuId = `${this._uid}-menu`;

    this._build();
    this._bind();
    this.layout();
    this._applyStyles();
  }

  /* ------------------------------ DOM ------------------------------ */

  _build() {
    const root = document.createElement("div");
    root.className = this._anchor ? "rm-root rm-anchor" : "rm-root";
    root.style.setProperty("--rm-height", `${this._height}px`);
    if (this._anchor) {
      const size = this._anchor.centerSize ?? ANCHOR_CENTER_SIZE;
      root.style.setProperty("--rm-center-size", `${size}px`);
      root.style.right = `${this._anchor.offsetRight ?? 0}px`;
      root.style.bottom = `${this._anchor.offsetBottom ?? 0}px`;
    }

    const stage = document.createElement("div");
    stage.className = "rm-stage";

    const center = document.createElement("button");
    center.type = "button";
    center.className = "rm-center rm-surface";
    center.setAttribute("aria-haspopup", "menu");
    center.setAttribute("aria-controls", this._menuId);
    center.setAttribute("aria-expanded", "false");
    center.setAttribute("aria-label", "Open actions");

    const plus = document.createElement("span");
    plus.className = "rm-plus";
    const barH = document.createElement("span");
    barH.className = "rm-bar rm-bar-h";
    const barV = document.createElement("span");
    barV.className = "rm-bar rm-bar-v";
    plus.append(barH, barV);
    center.appendChild(plus);

    const menu = document.createElement("div");
    menu.className = "rm-menu";
    menu.id = this._menuId;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Quick actions");
    menu.setAttribute("inert", "");

    this._actions.forEach((action, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "rm-item rm-surface";
      item.setAttribute("role", "menuitem");
      item.setAttribute("aria-label", action.label);
      item.setAttribute("data-action", action.key);
      item.tabIndex = -1;
      item.style.setProperty("--rm-color", action.color ?? "#f8f8f8");

      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "rm-glyph");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("width", "100");
      svg.setAttribute("height", "100");
      svg.setAttribute("fill", "#000");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      svg.innerHTML = action.shape;
      item.appendChild(svg);

      menu.appendChild(item);

      this._items.push({
        action,
        el: item,
        index,
        position: 0,
        velocity: 0,
        opacity: 0,
        blur: BLUR_MAX,
        fromOpacity: 0,
        fromBlur: BLUR_MAX,
        elapsed: 0,
        delay: 0,
      });
    });

    const live = document.createElement("div");
    live.className = "rm-live";
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");

    stage.append(center, menu, live);
    root.appendChild(stage);
    this._host.appendChild(root);

    this._root = root;
    this._stageEl = stage;
    this._centerEl = center;
    this._plusEl = plus;
    this._menuEl = menu;
    this._liveEl = live;
  }

  /* ---------------------------- listeners ---------------------------- */

  _bind() {
    this._onCenterClick = () => this.toggle(!this._open, { focusItem: this._open ? -1 : 0 });
    this._centerEl.addEventListener("click", this._onCenterClick);

    this._onCenterKeydown = (event) => this._handleCenterKey(event);
    this._centerEl.addEventListener("keydown", this._onCenterKeydown);

    this._onMenuClick = (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-action]") : null;
      if (!button) return;
      this._activate(button.getAttribute("data-action"));
    };
    this._menuEl.addEventListener("click", this._onMenuClick);

    this._onMenuKeydown = (event) => this._handleMenuKey(event);
    this._menuEl.addEventListener("keydown", this._onMenuKeydown);

    this._onFocusOut = (event) => {
      if (!this._open) return;
      const next = event.relatedTarget;
      if (next instanceof Node && this._root.contains(next)) return;
      this.toggle(false, { restoreFocus: false });
    };
    this._root.addEventListener("focusout", this._onFocusOut);

    this._onDocPointerDown = (event) => {
      if (!this._open) return;
      const target = event.target;
      if (target instanceof Node && this._root.contains(target)) return;
      this.toggle(false, { restoreFocus: false });
    };
    document.addEventListener("pointerdown", this._onDocPointerDown, true);
  }

  _handleCenterKey(event) {
    switch (event.key) {
      case "Enter":
      case " ":
      case "Spacebar":
        event.preventDefault();
        this.toggle(!this._open, { focusItem: this._open ? -1 : 0 });
        break;
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        this.toggle(true, { focusItem: 0 });
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        this.toggle(true, { focusItem: this._items.length - 1 });
        break;
      case "Escape":
        if (this._open) {
          event.preventDefault();
          this.toggle(false, { restoreFocus: true });
        }
        break;
      default:
        break;
    }
  }

  _handleMenuKey(event) {
    const total = this._items.length;
    const current = this._items.findIndex((item) => item.el === document.activeElement);
    const from = current < 0 ? this._roving : current;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        this._focusItem((from + 1) % total);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        this._focusItem((from - 1 + total) % total);
        break;
      case "Home":
        event.preventDefault();
        this._focusItem(0);
        break;
      case "End":
        event.preventDefault();
        this._focusItem(total - 1);
        break;
      case "Escape":
        event.preventDefault();
        this.toggle(false, { restoreFocus: true });
        break;
      case "Tab":
        // 交给 focusout 处理：焦点离开舞台即关闭
        break;
      default:
        break;
    }
  }

  _focusItem(index) {
    const item = this._items[index];
    if (!item) return;
    this._roving = index;
    this._items.forEach((entry, i) => {
      entry.el.tabIndex = i === index ? 0 : -1;
    });
    item.el.focus({ preventScroll: true });
  }

  _focusWhenVisible(index) {
    const item = this._items[index];
    if (!item) return;
    if (this._reducedMotion || item.opacity >= 0.95) {
      this._pendingFocus = null;
      this._focusItem(index);
      return;
    }
    this._pendingFocus = index;
  }

  _activate(key) {
    const item = this._items.find((entry) => entry.action.key === key);
    if (!item) return;
    this._liveEl.textContent = `Selected ${item.action.label}`;
    this._root.dispatchEvent(
      new CustomEvent("radial-menu-action", {
        detail: { action: item.action.key },
        bubbles: true,
        composed: true,
      }),
    );
    this.toggle(false, { restoreFocus: true });
  }

  /* ----------------------------- state ----------------------------- */

  get reducedMotion() {
    if (typeof this._reducedMotionOption === "boolean") return this._reducedMotionOption;
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  toggle(nextOpen, opts = {}) {
    const target = typeof nextOpen === "boolean" ? nextOpen : !this._open;
    if (target === this._open) {
      if (target && typeof opts.focusItem === "number" && opts.focusItem >= 0) {
        this._focusWhenVisible(opts.focusItem);
      }
      return;
    }

    this._open = target;
    this._target = target ? 1 : 0;

    this._items.forEach((item, index) => {
      item.fromOpacity = item.opacity;
      item.fromBlur = item.blur;
      item.elapsed = 0;
      item.delay = target ? index * OPEN_STAGGER : 0;
    });

    this._syncAria();

    // 通知外部（玻璃外壳）开合状态：展开时隐藏玻璃、收起时显示
    this._root.dispatchEvent(
      new CustomEvent("radial-menu-toggle", { detail: { open: target }, bubbles: true }),
    );

    if (this.reducedMotion) {
      this._snapToTarget();
      this._applyStyles();
      this._settleFocus(opts);
      return;
    }

    this._start();
    this._settleFocus(opts);
  }

  _settleFocus(opts) {
    if (typeof opts.focusItem === "number" && opts.focusItem >= 0) {
      this._focusWhenVisible(opts.focusItem);
      return;
    }
    if (opts.restoreFocus) {
      this._pendingFocus = null;
      this._centerEl.focus({ preventScroll: true });
    }
  }

  _syncAria() {
    const open = this._open;
    this._centerEl.setAttribute("aria-expanded", open ? "true" : "false");
    this._centerEl.setAttribute("aria-label", open ? "Close actions" : "Open actions");
    if (open) this._menuEl.removeAttribute("inert");
    else this._menuEl.setAttribute("inert", "");
  }

  _snapToTarget() {
    const target = this._target;
    for (const item of this._items) {
      item.position = target;
      item.velocity = 0;
      item.opacity = target;
      item.blur = target === 1 ? 0 : BLUR_MAX;
      item.fromOpacity = item.opacity;
      item.fromBlur = item.blur;
      item.elapsed = 0;
      item.delay = 0;
    }
    this._rotation.position = target;
    this._rotation.velocity = 0;
  }

  /* ------------------------------ loop ------------------------------ */

  _start() {
    if (this._destroyed) return;
    if (this._rafId) return;
    this._lastTime = typeof performance !== "undefined" ? performance.now() : Date.now();
    this._rafId = requestAnimationFrame(this._tick);
  }

  _tick = (now) => {
    this._rafId = 0;
    if (this._destroyed) return;

    const dt = Math.min(MAX_DT, Math.max(0, (now - this._lastTime) / 1000));
    this._lastTime = now;

    let active = this._stepRotation(dt);
    for (const item of this._items) {
      if (this._stepItem(item, dt)) active = true;
    }

    this._applyStyles();

    if (this._pendingFocus !== null) {
      const item = this._items[this._pendingFocus];
      if (item && item.opacity >= 0.95) {
        const index = this._pendingFocus;
        this._pendingFocus = null;
        this._focusItem(index);
      }
    }

    if (active) this._rafId = requestAnimationFrame(this._tick);
  };

  _stepRotation(dt) {
    const target = this._target;
    const spring = target === 1 ? SPRING_OPEN : SPRING_CLOSE;
    const h = dt / SUBSTEPS;

    for (let s = 0; s < SUBSTEPS; s++) {
      const accel = (target - this._rotation.position) * spring.k - this._rotation.velocity * spring.c;
      this._rotation.velocity += accel * h;
      this._rotation.position += this._rotation.velocity * h;
    }

    if (
      Math.abs(target - this._rotation.position) < SETTLE_POS &&
      Math.abs(this._rotation.velocity) < SETTLE_VEL
    ) {
      this._rotation.position = target;
      this._rotation.velocity = 0;
      return false;
    }
    return true;
  }

  _stepItem(item, dt) {
    const target = this._target;
    item.elapsed += dt;

    if (item.elapsed < item.delay) return true;

    const activeDt = Math.min(dt, item.elapsed - item.delay);
    if (activeDt <= 0) return true;

    const spring = target === 1 ? SPRING_OPEN : SPRING_CLOSE;
    const h = activeDt / SUBSTEPS;

    for (let s = 0; s < SUBSTEPS; s++) {
      const accel = (target - item.position) * spring.k - item.velocity * spring.c;
      item.velocity += accel * h;
      item.position += item.velocity * h;
    }

    let moving = false;
    if (
      Math.abs(target - item.position) < SETTLE_POS &&
      Math.abs(item.velocity) < SETTLE_VEL
    ) {
      item.position = target;
      item.velocity = 0;
    } else {
      moving = true;
    }

    const t = item.elapsed - item.delay;
    const opening = target === 1;

    const nextOpacity =
      item.fromOpacity +
      (target - item.fromOpacity) * smoothstep(t / (opening ? DUR_OPACITY_OPEN : DUR_OPACITY_CLOSE));
    const blurTarget = opening ? 0 : BLUR_MAX;
    const nextBlur =
      item.fromBlur + (blurTarget - item.fromBlur) * smoothstep(t / (opening ? DUR_BLUR_OPEN : DUR_BLUR_CLOSE));

    if (nextOpacity !== item.opacity || nextBlur !== item.blur) moving = true;
    item.opacity = nextOpacity;
    item.blur = nextBlur;

    return moving;
  }

  _applyStyles() {
    const rotation = this._rotation.position;
    this._plusEl.style.transform = `rotate(${(45 * rotation).toFixed(3)}deg)`;
    this._plusEl.style.opacity = (1 - 0.4 * clamp01(rotation)).toFixed(4);

    for (let i = 0; i < this._items.length; i++) {
      const item = this._items[i];
      const radius = RADIUS_FAR - (RADIUS_FAR - RADIUS_NEAR) * item.position;
      const angle = ((ANGLE_START + i * ANGLE_STEP) * Math.PI) / 180;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      const el = item.el;
      el.style.transform = `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0)`;
      el.style.opacity = item.opacity.toFixed(4);
      el.style.filter = item.blur < 0.01 ? "none" : `blur(${item.blur.toFixed(2)}px)`;
      el.style.visibility = item.opacity <= 0.001 ? "hidden" : "visible";

      const interactive = this._open && item.opacity >= 0.95;
      el.style.pointerEvents = interactive ? "auto" : "none";
      if (el.inert === interactive) el.inert = !interactive;
      if (!interactive && document.activeElement === el) {
        el.blur();
      }
    }
  }

  /* ---------------------------- public API ---------------------------- */

  layout() {
    if (this._destroyed) return;

    // 锚定模式：舞台固定 1:1，中心按钮缩到 centerSize，整环按 centerSize/194 等比
    if (this._anchor) {
      const size = this._anchor.centerSize ?? ANCHOR_CENTER_SIZE;
      const k = size / 194;
      this._stageEl.style.transform = `scale(${k})`;
      return;
    }

    const rect = this._root.getBoundingClientRect();
    const width = rect.width || STAGE_SIZE;
    const height = rect.height || this._height;
    const k = Math.min(width / STAGE_SIZE, height / STAGE_SIZE) || 1;
    this._stageEl.style.transform = `scale(${k})`;
  }

  setOptions(next = {}) {
    if (this._destroyed) return;
    if (typeof next.height === "number" && next.height > 0) {
      this._height = next.height;
      this._root.style.setProperty("--rm-height", `${next.height}px`);
      this.layout();
    }
    if ("reducedMotion" in next) {
      this._reducedMotionOption = next.reducedMotion;
      if (this.reducedMotion) {
        this._snapToTarget();
        this._applyStyles();
      }
    }
  }

  whenReady(callback) {
    if (typeof callback !== "function") return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!this._destroyed) callback();
      });
    });
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;

    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }

    this._centerEl.removeEventListener("click", this._onCenterClick);
    this._centerEl.removeEventListener("keydown", this._onCenterKeydown);
    this._menuEl.removeEventListener("click", this._onMenuClick);
    this._menuEl.removeEventListener("keydown", this._onMenuKeydown);
    this._root.removeEventListener("focusout", this._onFocusOut);
    document.removeEventListener("pointerdown", this._onDocPointerDown, true);

    this._root.remove();
    this._items = [];
    this._pendingFocus = null;
  }
}
