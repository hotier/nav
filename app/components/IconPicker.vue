<template>
  <div class="space-y-3">
    <!--
      搜索框 = 原本的图标输入框。
      左侧显示当前图标，右侧可直接输入中文/英文关键词。
      有结果时在输入框下方浮出面板（绝对定位，不挤占表单高度）。
    -->
    <div ref="wrapRef" class="relative">
      <UInput
        ref="searchRef"
        :model-value="keyword"
        :placeholder="`搜索图标（中文/英文），当前：${modelValue || 'Folder'}`"
        class="w-full"
        @update:model-value="onInput"
        @focus="onFocus"
        @keydown.esc="panelOpen = false"
      >
        <template #leading>
          <span class="flex h-5 w-5 items-center justify-center text-primary">
            <DynamicIcon :name="modelValue || 'Folder'" class-name="h-4 w-4" />
          </span>
        </template>
        <template #trailing>
          <UIcon v-if="searching" name="i-lucide-loader-circle" class="h-3.5 w-3.5 animate-spin" />
          <UButton
            v-else-if="keyword"
            variant="link"
            color="neutral"
            size="xs"
            icon="i-lucide-x"
            square
            aria-label="清空搜索"
            :ui="{ base: 'p-0' }"
            @click="clearKeyword"
          />
          <UIcon v-else name="i-lucide-chevron-down" class="h-3.5 w-3.5 text-muted-foreground" />
        </template>
      </UInput>

      <!-- 下拉结果面板：绝对定位在输入框下方 -->
      <div
        v-if="panelOpen && keyword.trim()"
        class="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-2 shadow-xl"
      >
        <!-- 搜索中 -->
        <div v-if="searching" class="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
          <UIcon name="i-lucide-loader-circle" class="h-3.5 w-3.5 animate-spin" />
          搜索中…
        </div>

        <!-- 无结果 -->
        <div v-else-if="results.length === 0" class="py-6 text-center text-xs text-muted-foreground">
          没有匹配的图标，换个关键词试试
        </div>

        <!-- 结果网格 -->
        <template v-else>
          <p class="mb-1.5 px-1 text-[11px] text-muted-foreground">
            找到 {{ results.length }} 个图标<span v-if="results.length >= 120">（仅前 120）</span>
          </p>
          <div class="grid grid-cols-8 gap-1 sm:grid-cols-10">
            <UTooltip
              v-for="icon in results"
              :key="icon"
              :text="tooltipFor(icon)"
              :delay-duration="150"
            >
              <button
                type="button"
                class="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
                :class="isSelected(icon)
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-transparent text-muted-foreground hover:border-border hover:bg-muted'"
                :aria-label="icon"
                @click="pick(icon)"
              >
                <DynamicIcon :name="icon" class-name="h-4 w-4" />
              </button>
            </UTooltip>
          </div>
        </template>
      </div>
    </div>

    <!-- 两行常用图标：固定展示，不随搜索变化 -->
    <div>
      <p class="mb-1.5 text-[11px] text-muted-foreground">常用图标</p>
      <div class="grid grid-cols-8 gap-1 sm:grid-cols-10">
        <UTooltip
          v-for="icon in presetIcons"
          :key="icon"
          :text="tooltipFor(icon)"
          :delay-duration="150"
        >
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
            :class="isSelected(icon)
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-transparent text-muted-foreground hover:border-border hover:bg-muted'"
            :aria-label="icon"
            @click="pick(icon)"
          >
            <DynamicIcon :name="icon" class-name="h-4 w-4" />
          </button>
        </UTooltip>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

/**
 * 两行常用图标（每行 10 个 = 20 个）。
 * 全部为 lucide 实际存在的名字，`kebabIconName()` 负责转 kebab。
 */
const PRESETS = [
  "Folder", "House", "Star", "Bookmark", "Code", "Briefcase", "Camera", "Gamepad2", "Music", "Cloud",
  "Database", "FileText", "Globe", "Heart", "Book", "Coffee", "Plane", "ShoppingBag", "Wrench", "Flame",
];

const keyword = ref("");
const results = ref<string[]>([]);
const searching = ref(false);
const panelOpen = ref(false);

const wrapRef = ref<HTMLElement | null>(null);
const searchRef = ref<{ inputRef?: HTMLInputElement } | null>(null);

const presetIcons = computed(() => PRESETS);

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/** 输入即搜索（防抖 250ms），并展开面板 */
function onInput(value: string) {
  keyword.value = value;
  panelOpen.value = value.trim().length > 0;

  if (debounceTimer) clearTimeout(debounceTimer);

  const q = value.trim();
  if (!q) {
    results.value = [];
    searching.value = false;
    return;
  }

  searching.value = true;
  debounceTimer = setTimeout(() => void search(q), 250);
}

function onFocus() {
  if (keyword.value.trim()) panelOpen.value = true;
}

async function search(q: string) {
  try {
    const res = await $fetch<{ data: string[] }>("/api/icons", { query: { q } });
    if (keyword.value.trim() !== q) return;
    results.value = (res.data ?? []).map(kebabToPascal);
  } catch {
    results.value = [];
  } finally {
    if (keyword.value.trim() === q) searching.value = false;
  }
}

function clearKeyword() {
  keyword.value = "";
  results.value = [];
  searching.value = false;
  panelOpen.value = false;
  searchRef.value?.inputRef?.focus();
}

/** 点击外部关闭面板 */
function onDocPointerDown(e: PointerEvent) {
  if (!panelOpen.value) return;
  const el = wrapRef.value;
  if (el && e.target instanceof Node && el.contains(e.target)) return;
  panelOpen.value = false;
}

onMounted(() => document.addEventListener("pointerdown", onDocPointerDown, true));
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocPointerDown, true);
  if (debounceTimer) clearTimeout(debounceTimer);
});

/** 接口返回 kebab 名，写回时统一 PascalCase（与数据库既有数据一致） */
function kebabToPascal(kebab: string): string {
  return kebab
    .split("-")
    .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : s))
    .join("");
}

/** 选中图标：写回表单并关闭面板、清空关键词 */
function pick(icon: string) {
  emit("update:modelValue", icon);
  keyword.value = "";
  results.value = [];
  panelOpen.value = false;
}

/** 选中判断：忽略大小写与 kebab/Pascal 差异 */
function isSelected(icon: string): boolean {
  const normalize = (v: string) => v.replace(/[-_\s]/g, "").toLowerCase();
  return normalize(props.modelValue) === normalize(icon);
}

/** tooltip：英文名 · 中文名 */
function tooltipFor(icon: string): string {
  const zh = ZH_LOOKUP[kebabIconName(icon)]?.[0];
  return zh ? `${icon} · ${zh}` : icon;
}

/**
 * 中文别名查找表（客户端只读副本）。
 * 与服务端 `server/utils/icon-zh.ts` 同步，用于 tooltip。
 */
const ZH_LOOKUP: Record<string, string[]> = {
  folder: ["文件夹"], "folder-open": ["打开文件夹"], "folder-plus": ["新建文件夹"],
  file: ["文件"], "file-text": ["文档"], files: ["多文件"], archive: ["归档"], box: ["盒子"], package: ["软件包"], layers: ["图层"],
  house: ["首页"], home: ["首页"], menu: ["菜单"], "layout-grid": ["布局"], grid: ["网格"], table: ["表格"], list: ["列表"],
  columns: ["分栏"], sidebar: ["侧边栏"], ellipsis: ["更多"], "chevron-down": ["展开"], "chevron-right": ["下一级"],
  "arrow-left": ["返回"], "arrow-right": ["前进"], "arrow-up": ["向上"], "arrow-down": ["向下"], "external-link": ["外链"],
  x: ["关闭"], check: ["确认"], plus: ["添加"], minus: ["减少"],
  search: ["搜索"], settings: ["设置"], "settings-2": ["设置"], filter: ["筛选"], "refresh-cw": ["刷新"],
  "rotate-ccw": ["撤销"], "undo-2": ["撤销"], "redo-2": ["重做"], save: ["保存"], copy: ["复制"], scissors: ["剪切"],
  clipboard: ["剪贴板"], trash: ["删除"], "trash-2": ["删除"], pencil: ["编辑"], "square-pen": ["编辑"],
  "pen-tool": ["钢笔"], brush: ["画笔"], palette: ["调色板"], download: ["下载"], upload: ["上传"],
  share: ["分享"], "share-2": ["分享"], link: ["链接"], "link-2": ["链接"], unlink: ["取消链接"],
  star: ["星标"], bookmark: ["书签"], heart: ["喜欢"], pin: ["置顶"], "pin-off": ["取消置顶"],
  tag: ["标签"], tags: ["标签"], flag: ["旗帜"], eye: ["查看"], "eye-off": ["隐藏"],
  lock: ["锁"], unlock: ["解锁"], shield: ["安全"], key: ["钥匙"], bell: ["通知"], "bell-off": ["静音"],
  image: ["图片"], video: ["视频"], film: ["电影"], camera: ["相机"], music: ["音乐"], "music-2": ["音乐"],
  "music-4": ["音乐"], headphones: ["耳机"], mic: ["麦克风"], play: ["播放"], pause: ["暂停"],
  "book-open": ["阅读"], book: ["书籍"], newspaper: ["新闻"], rss: ["订阅"],
  code: ["代码"], "code-xml": ["代码"], terminal: ["终端"], server: ["服务器"], database: ["数据库"],
  "database-zap": ["数据库"], cpu: ["处理器"], "hard-drive": ["硬盘"], "git-branch": ["分支"],
  "git-commit": ["提交"], "git-merge": ["合并"], github: ["代码托管"], bug: ["缺陷"], braces: ["花括号"],
  binary: ["二进制"], bot: ["机器人"], brain: ["智能"], sparkles: ["闪光"], rocket: ["火箭"], zap: ["闪电"],
  cloud: ["云"], "cloud-upload": ["云上传"], "cloud-download": ["云下载"], globe: ["全球"], wifi: ["无线"],
  "wifi-off": ["断网"], router: ["路由器"], network: ["网络"], "shield-check": ["已验证"],
  user: ["用户"], "user-round": ["用户"], users: ["用户组"], "user-plus": ["添加用户"],
  mail: ["邮件"], "message-circle": ["消息"], "message-square": ["对话"], send: ["发送"], phone: ["电话"],
  "thumbs-up": ["点赞"], smile: ["微笑"],
  clock: ["时间"], calendar: ["日历"], "calendar-days": ["日历"], timer: ["计时器"], history: ["历史"],
  "chart-bar": ["图表"], "chart-line": ["折线图"], "chart-pie": ["饼图"], "chart-area": ["面积图"],
  "trending-up": ["增长"], "trending-down": ["下降"], activity: ["动态"], gauge: ["仪表盘"],
  coffee: ["咖啡"], plane: ["飞机"], map: ["地图"], compass: ["指南针"], trophy: ["奖杯"], award: ["奖章"],
  medal: ["奖牌"], gift: ["礼物"], crown: ["会员"], gem: ["宝石"], flame: ["热门"],
  lightbulb: ["灵感"], "graduation-cap": ["教育"], briefcase: ["工作"], wrench: ["工具"], hammer: ["构建"],
  "shopping-bag": ["购物"], "shopping-cart": ["购物车"], "credit-card": ["支付"], wallet: ["钱包"],
  dice: ["骰子"], gamepad: ["游戏"], "gamepad-2": ["游戏"], target: ["目标"],
  "loader-pinwheel": ["加载"], "loader-circle": ["加载中"],
  sun: ["浅色"], moon: ["深色"], monitor: ["桌面"], smartphone: ["移动端"], laptop: ["电脑"],
  keyboard: ["键盘"], mouse: ["鼠标"], printer: ["打印机"],
  type: ["文字"], bold: ["加粗"], italic: ["斜体"], underline: ["下划线"],
};
</script>
