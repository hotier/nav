<template>
  <div class="flex h-[calc(100dvh-2.5rem)] flex-col gap-4 overflow-hidden">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-foreground font-display">操作日志</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          共 {{ total }} 条记录<span v-if="hasFilters"> · 已筛选</span>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          variant="soft"
          color="neutral"
          icon="i-lucide-refresh-cw"
          :loading="pending"
          aria-label="刷新"
          @click="refresh()"
        />
        <UButton icon="i-lucide-download" :loading="exporting" @click="exportCsv">
          导出
        </UButton>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="keyword"
        icon="i-lucide-search"
        placeholder="搜索实体、操作人或动作"
        class="w-full sm:w-64"
      />
      <USelect v-model="actionFilter" :items="actionItems" class="w-40" />
      <USelect v-model="entityFilter" :items="entityItems" class="w-36" />
      <UButton
        v-if="hasFilters"
        variant="ghost"
        color="neutral"
        size="sm"
        icon="i-lucide-x"
        @click="resetFilters"
      >
        清除筛选
      </UButton>
    </div>

    <div class="mb-6 min-h-0 flex-1">
      <DataTable
        :columns="columns"
        :data="rows"
        row-key="id"
        sticky-header
        :loading="pending"
        :loading-rows="10"
        :min-width="0"
        body-height="fill"
        class="h-full"
        empty-text="还没有操作记录"
      >
      <template #cell-createdAt="{ row }">
        <span class="text-xs tabular-nums text-foreground">{{ formatDateTime(row.createdAt) }}</span>
      </template>

      <template #cell-operator="{ row }">
        <span class="block max-w-[10rem] truncate text-xs text-foreground">
          {{ row.operatorName || row.operatorId || "系统/匿名" }}
        </span>
      </template>

      <template #cell-action="{ row }">
        <span class="text-xs text-foreground">{{ actionLabel(row.action) }}</span>
      </template>

      <template #cell-entity="{ row }">
        <div class="max-w-[12rem]">
          <div class="truncate text-xs text-foreground" :title="row.entityLabel || ''">
            {{ row.entityLabel || "—" }}
          </div>
        </div>
      </template>

      <template #cell-entityType="{ row }">
        <span class="text-xs text-foreground">{{ entityTypeLabel(row.entityType) }}</span>
      </template>

      <template #cell-details="{ row }">
        <div class="max-w-[24rem]">
          <p
            v-if="row.details"
            class="truncate font-mono text-xs text-foreground"
            :title="row.details"
          >
            {{ truncate(row.details, 60) }}
          </p>
          <span v-else class="text-xs text-foreground">—</span>
        </div>
      </template>

      <template #cell-ip="{ row }">
        <span class="block max-w-[10rem] truncate font-mono text-xs text-foreground">{{ row.ip || "—" }}</span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-scroll-text"
          :title="hasFilters ? '没有符合条件的日志' : '还没有操作记录'"
          :description="hasFilters ? '调整筛选条件后重试' : '用户操作后会自动记录在这里'"
        />
      </template>
      </DataTable>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <span class="text-xs text-muted-foreground">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
      <div class="flex items-center gap-1">
        <UButton
          variant="ghost"
          color="neutral"
          class="h-8 w-8 justify-center p-0"
          icon="i-lucide-chevrons-left"
          :disabled="page <= 1 || pending"
          aria-label="首页"
          @click="goPage(1)"
        />
        <UButton
          variant="ghost"
          color="neutral"
          class="h-8 w-8 justify-center p-0"
          icon="i-lucide-chevron-left"
          :disabled="page <= 1 || pending"
          aria-label="上一页"
          @click="goPage(page - 1)"
        />

        <template v-for="(item, i) in pageItems" :key="i">
          <span v-if="item === '…'" class="flex h-8 w-8 items-center justify-center text-xs text-muted-foreground">…</span>
          <UButton
            v-else
            :variant="item === page ? 'soft' : 'ghost'"
            :color="item === page ? 'primary' : 'neutral'"
            class="h-8 w-8 justify-center p-0 text-xs tabular-nums"
            :disabled="pending"
            @click="goPage(item as number)"
          >
            {{ item }}
          </UButton>
        </template>

        <UButton
          variant="ghost"
          color="neutral"
          class="h-8 w-8 justify-center p-0"
          icon="i-lucide-chevron-right"
          :disabled="page >= totalPages || pending"
          aria-label="下一页"
          @click="goPage(page + 1)"
        />
        <UButton
          variant="ghost"
          color="neutral"
          class="h-8 w-8 justify-center p-0"
          icon="i-lucide-chevrons-right"
          :disabled="page >= totalPages || pending"
          aria-label="末页"
          @click="goPage(totalPages)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AuditLog } from "~~/shared/types";
import type { DataTableColumn } from "~/components/ui/data-table/types";
import DataTable from "~/components/ui/data-table/DataTable.vue";

definePageMeta({ middleware: "auth", layout: "dashboard" });

const PAGE_SIZE = 10;

const columns: DataTableColumn<AuditLog>[] = [
  { id: "createdAt", key: "createdAt", header: "时间", width: "auto" },
  { id: "operator", header: "操作人", width: "auto" },
  { id: "action", key: "action", header: "操作", width: "auto" },
  { id: "entityType", header: "对象类型", width: "auto" },
  { id: "entity", header: "对象", width: "auto" },
  { id: "details", header: "详情", width: "auto" },
  { id: "ip", header: "IP", width: "auto" },
];

const requestFetch = useRequestFetch();
const queryCache = useQueryCache();
const toast = useAppToast();

const keyword = ref("");
const actionFilter = ref("all");
const entityFilter = ref("all");
const page = ref(1);

const actionLabels: Record<string, string> = {
  login: "登录",
  logout: "登出",
  register: "注册",
  "password.reset": "重置密码",
  "password.forgot": "忘记密码",
  "account.update": "账户更新",
  "link.create": "新建链接",
  "link.update": "编辑链接",
  "link.delete": "删除链接",
  "link.move": "移动链接",
  "link.reorder": "链接排序",
  "category.create": "新建分类",
  "category.update": "编辑分类",
  "category.delete": "删除分类",
  "user.create": "新建用户",
  "user.update": "编辑用户",
  "user.delete": "删除用户",
  import: "导入",
};

const actionItems = [
  { label: "全部操作", value: "all" },
  ...Object.entries(actionLabels).map(([value, label]) => ({ label, value })),
];

const entityItems = [
  { label: "全部对象", value: "all" },
  { label: "认证", value: "Auth" },
  { label: "账户", value: "Account" },
  { label: "链接", value: "Link" },
  { label: "分类", value: "Category" },
  { label: "用户", value: "User" },
];

const hasFilters = computed(
  () => keyword.value !== "" || actionFilter.value !== "all" || entityFilter.value !== "all",
);

const queryParams = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  keyword: keyword.value || undefined,
  action: actionFilter.value !== "all" ? actionFilter.value : undefined,
  entityType: entityFilter.value !== "all" ? entityFilter.value : undefined,
}));

const { data, status } = useQuery({
  key: () => qk.auditLogs(queryParams.value),
  query: () =>
    withFallback(
      requestFetch<{ data: AuditLog[]; total: number; page: number; pageSize: number }>(
        "/api/audit-logs",
        { query: queryParams.value },
      ),
      { data: [], total: 0, page: 1, pageSize: PAGE_SIZE },
    ),
});

const rows = computed<AuditLog[]>(() => data.value?.data ?? []);

// 用最近一次有效的 total：翻页时新 key 会进入 pending、data 暂时是空初始值，
// 若直接用 data.total 会瞬间归零导致页码器塌成只显示“1”。这里记住上次有效值。
const knownTotal = ref(0);
watch(
  () => data.value,
  (d) => {
    if (d && typeof d.total === "number") knownTotal.value = d.total;
  },
  { immediate: true },
);
const total = computed(() => knownTotal.value);
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)));

/**
 * 页码序列（带省略号）：始终显示首末页 + 当前页附近，其余用 … 折叠。
 * 例：当前 5 / 共 10 → [1, …, 4, 5, 6, …, 10]
 */
const pageItems = computed<Array<number | "…">>(() => {
  const totalPagesCount = totalPages.value;
  const current = page.value;
  if (totalPagesCount <= 7) {
    return Array.from({ length: totalPagesCount }, (_, i) => i + 1);
  }
  const items: Array<number | "…"> = [];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPagesCount - 1, current + 1);
  items.push(1);
  if (left > 2) items.push("…");
  for (let p = left; p <= right; p++) items.push(p);
  if (right < totalPagesCount - 1) items.push("…");
  items.push(totalPagesCount);
  return items;
});
const pending = computed(() => status.value === "pending");

const refresh = () => queryCache.invalidateQueries({ key: ["auditLogs"] });

const exporting = ref(false);
async function exportCsv() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const params = new URLSearchParams();
    if (keyword.value) params.set("keyword", keyword.value);
    if (actionFilter.value !== "all") params.set("action", actionFilter.value);
    if (entityFilter.value !== "all") params.set("entityType", entityFilter.value);
    const qs = params.toString();

    const res = await fetch(`/api/audit-logs/export${qs ? `?${qs}` : ""}`, {
      credentials: "same-origin",
    });
    if (!res.ok) throw new Error(`导出失败（${res.status}）`);
    const blob = await res.blob();

    // 从 Content-Disposition 取文件名，取不到就用默认
    let filename = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    const cd = res.headers.get("content-disposition") || "";
    const m = cd.match(/filename="?([^"]+)"?/);
    if (m) filename = m[1];

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("已导出操作日志");
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "导出失败");
  } finally {
    exporting.value = false;
  }
}

// 筛选变化时回到第一页
watch([keyword, actionFilter, entityFilter], () => {
  page.value = 1;
});

function goPage(p: number) {
  if (p < 1 || p > totalPages.value) return;
  page.value = p;
}

function resetFilters() {
  keyword.value = "";
  actionFilter.value = "all";
  entityFilter.value = "all";
  page.value = 1;
}

function actionLabel(action: string): string {
  if (action.endsWith(".failed")) {
    const base = action.slice(0, -".failed".length);
    return `${actionLabels[base] ?? base}·失败`;
  }
  return actionLabels[action] ?? action;
}

const entityTypeLabels: Record<string, string> = {
  Auth: "认证",
  Account: "账户",
  Link: "链接",
  Category: "分类",
  User: "用户",
  System: "系统",
};

function entityTypeLabel(type: string): string {
  return entityTypeLabels[type] ?? type;
}

/** 详情列按字符截断，超出补省略号；全文见 title 悬停提示 */
function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 统一按北京时间（Asia/Shanghai）显示到秒，不随查看者浏览器时区漂移 */
function formatDateTime(value: string | Date): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}
</script>
