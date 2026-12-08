<script setup lang="ts" generic="TRow extends DataTableRow">
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  isFunction,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
} from "@tanstack/vue-table";
import type {
  ColumnDef,
  SortDirection,
  SortingState,
  Updater,
} from "@tanstack/vue-table";
import type {
  DataTableAriaSort,
  DataTableColumn,
  DataTableProps,
  DataTableRow,
} from "./types";

const props = withDefaults(defineProps<DataTableProps<TRow>>(), {
  searchable: false,
  searchPlaceholder: "搜索…",
  flashChanges: true,
  emptyText: "暂无数据",
  caption: "",
  class: "",
  selectable: false,
  selected: () => [],
  stickyHeader: false,
  loading: false,
  loadingRows: 6,
  minWidth: 0,
});

const emit = defineEmits<{ "update:selected": [ids: string[]] }>();

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
});

/** 每列稳定 id：虚拟列用 `id`，数据列用 `key` */
function columnId(column: DataTableColumn<TRow>): string {
  return column.id ?? (column.key as string) ?? "";
}

const columns = computed<ColumnDef<typeof features, TRow>[]>(() =>
  props.columns.map((column) => {
    const id = columnId(column);
    return {
      id,
      header: column.header,
      // 虚拟列没有字段，accessorFn 返回 undefined（不参与搜索/排序）
      accessorFn: column.key ? (row: TRow) => row[column.key as keyof TRow] : undefined,
      enableSorting: Boolean(column.key) && column.sortable !== false,
      enableGlobalFilter: Boolean(column.key),
    } as ColumnDef<typeof features, TRow>;
  }),
);

const sorting = ref<SortingState>([]);
const query = ref("");
const state = computed(() => ({
  sorting: sorting.value,
  globalFilter: query.value,
}));

function resolve<T>(updater: Updater<T>, current: T): T {
  return isFunction(updater) ? updater(current) : updater;
}

const table = useTable({
  features,
  columns,
  data: computed(() => props.data),
  state,
  getRowId: (row: TRow) => String(row[props.rowKey]),
  globalFilterFn: "includesString",
  enableSortingRemoval: true,
  onSortingChange: (updater: Updater<SortingState>) => {
    sorting.value = resolve(updater, sorting.value);
  },
  onGlobalFilterChange: (updater: Updater<string>) => {
    query.value = resolve(updater, query.value);
  },
});

const byId = computed(
  () => new Map(props.columns.map((column) => [columnId(column), column])),
);

function columnFor(id: string): DataTableColumn<TRow> | undefined {
  return byId.value.get(id);
}

function valueOf(id: string, row: TRow): unknown {
  const column = columnFor(id);
  return column?.key ? row[column.key] : undefined;
}

function display(id: string, row: TRow): string {
  const column = columnFor(id);
  if (!column?.key) return "";
  const value = row[column.key];
  if (column.format) return column.format(value, row);
  return value == null ? "" : String(value);
}

function headerClass(column: DataTableColumn<TRow> | undefined): string {
  if (!column) return "text-left";
  return column.align === "end" ? "text-right" : "text-left";
}

function cellClass(column: DataTableColumn<TRow> | undefined): string {
  if (!column) return "text-left";
  return column.align === "end" ? "text-right tabular-nums" : "text-left";
}

function hideClass(column: DataTableColumn<TRow> | undefined): string {
  const bp = column?.hideBelow;
  if (!bp) return "";
  return `hidden ${bp}:table-cell`;
}

function widthClass(column: DataTableColumn<TRow> | undefined): string {
  if (column?.width === "full") return "w-full";
  if (column?.width === "auto") return "w-px whitespace-nowrap";
  return "";
}

// Flash rows whose values changed since the last data update. One timer sweeps
// expired rows so a fast feed never cancels a pending un-flash.
const FLASH_MS = 900;
const flashUntil = ref(new Map<string, number>());
const flashing = computed(() => new Set(flashUntil.value.keys()));
let previous = new Map<string, string>();
let sweepTimer: ReturnType<typeof setTimeout> | null = null;

function clearSweep(): void {
  if (sweepTimer !== null) {
    clearTimeout(sweepTimer);
    sweepTimer = null;
  }
}

function schedule(): void {
  clearSweep();
  const soonest = Math.min(...flashUntil.value.values());
  const delay = Math.max(0, soonest - Date.now());
  sweepTimer = setTimeout(() => {
    sweepTimer = null;
    const now = Date.now();
    const next = new Map([...flashUntil.value].filter(([, until]) => until > now));
    flashUntil.value = next;
    if (next.size > 0) schedule();
  }, delay);
}

onBeforeUnmount(clearSweep);

watch(
  () => props.data,
  (rows) => {
    const current = new Map(
      rows.map((row) => [String(row[props.rowKey]), JSON.stringify(row)]),
    );
    if (props.flashChanges && previous.size > 0) {
      const until = Date.now() + FLASH_MS;
      const changed = [...current].filter(([key, snapshot]) => {
        const before = previous.get(key);
        return before !== undefined && before !== snapshot;
      });
      if (changed.length > 0) {
        const next = new Map(flashUntil.value);
        for (const [key] of changed) next.set(key, until);
        flashUntil.value = next;
        schedule();
      }
    }
    previous = current;
  },
  { immediate: true, deep: true },
);

const searchId = useId();
const rows = computed(() => table.getRowModel().rows);

function sortIcon(direction: false | SortDirection): string {
  if (direction === "asc") return "i-lucide-arrow-up";
  if (direction === "desc") return "i-lucide-arrow-down";
  return "i-lucide-arrow-up-down";
}

function ariaSort(direction: false | SortDirection): DataTableAriaSort {
  if (direction === "asc") return "ascending";
  if (direction === "desc") return "descending";
  return "none";
}

function onSearch(event: Event): void {
  if (event.target instanceof HTMLInputElement) query.value = event.target.value;
}

/* ------------------------------ selection ------------------------------ */

const selectedSet = computed(() => new Set(props.selected));

function rowId(row: TRow): string {
  return String(row[props.rowKey]);
}

function isSelected(row: TRow): boolean {
  return selectedSet.value.has(rowId(row));
}

function toggleRow(row: TRow): void {
  const id = rowId(row);
  const next = new Set(selectedSet.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  emit("update:selected", [...next]);
}

const allVisibleIds = computed(() => rows.value.map((row) => String(row.id)));

const allSelected = computed(
  () => allVisibleIds.value.length > 0 && allVisibleIds.value.every((id) => selectedSet.value.has(id)),
);

const someSelected = computed(
  () => allVisibleIds.value.some((id) => selectedSet.value.has(id)) && !allSelected.value,
);

function toggleAll(): void {
  if (allSelected.value) {
    const next = new Set(selectedSet.value);
    for (const id of allVisibleIds.value) next.delete(id);
    emit("update:selected", [...next]);
    return;
  }
  const next = new Set(selectedSet.value);
  for (const id of allVisibleIds.value) next.add(id);
  emit("update:selected", [...next]);
}

const colSpan = computed(() => props.columns.length + (props.selectable ? 1 : 0));

defineExpose({
  /** 清空全局搜索 */
  clearSearch: () => {
    query.value = "";
  },
  /** 当前过滤后的行数 */
  visibleCount: computed(() => rows.value.length),
});
</script>

<template>
  <div :class="['flex w-full flex-col gap-3', props.class]">
    <div v-if="props.searchable" class="relative max-w-xs">
      <UIcon
        name="i-lucide-search"
        class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
      <label :for="searchId" class="sr-only">{{ props.searchPlaceholder }}</label>
      <input
        :id="searchId"
        type="search"
        :value="query"
        :placeholder="props.searchPlaceholder"
        class="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        @input="onSearch"
      >
    </div>

    <div class="overflow-x-auto rounded-xl border border-border bg-card">
      <table
        class="w-full border-collapse text-sm"
        :style="props.minWidth ? { minWidth: `${props.minWidth}px` } : undefined"
      >
        <caption v-if="props.caption" class="sr-only">
          {{ props.caption }}
        </caption>
        <thead :class="props.stickyHeader ? 'sticky top-0 z-10 bg-card' : ''">
          <tr
            v-for="group in table.getHeaderGroups()"
            :key="group.id"
            class="border-b border-border/60 bg-muted/40"
          >
            <th
              v-if="props.selectable"
              scope="col"
              class="h-10 w-px px-3"
            >
              <input
                type="checkbox"
                class="size-3.5 cursor-pointer accent-primary"
                :checked="allSelected"
                :indeterminate.prop="someSelected"
                aria-label="全选当前行"
                @change="toggleAll"
              >
            </th>
            <th
              v-for="header in group.headers"
              :key="header.id"
              scope="col"
              :aria-sort="ariaSort(header.column.getIsSorted())"
              :class="[
                'h-10 px-4 text-xs font-medium text-muted-foreground',
                headerClass(columnFor(header.column.id)),
                widthClass(columnFor(header.column.id)),
                hideClass(columnFor(header.column.id)),
              ]"
            >
              <button
                v-if="header.column.getCanSort()"
                type="button"
                :class="[
                  'inline-flex items-center gap-1.5 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
                  header.column.getIsSorted() ? 'text-foreground' : '',
                ]"
                @click="header.column.getToggleSortingHandler()?.($event)"
              >
                {{ columnFor(header.column.id)?.header }}
                <UIcon :name="sortIcon(header.column.getIsSorted())" class="h-3.5 w-3.5" />
              </button>
              <span v-else>{{ columnFor(header.column.id)?.header }}</span>
            </th>
          </tr>
        </thead>

        <tbody>
          <!-- 加载态：骨架行，行高与真实行一致，避免内容跳动 -->
          <template v-if="props.loading">
            <tr v-for="i in props.loadingRows" :key="`sk-${i}`" class="border-b border-border/40 last:border-0">
              <td v-if="props.selectable" class="h-14 px-3">
                <div class="h-3.5 w-3.5 animate-pulse rounded bg-muted" />
              </td>
              <td
                v-for="column in props.columns"
                :key="columnId(column)"
                class="h-14 px-4"
                :class="hideClass(column)"
              >
                <div class="h-3 animate-pulse rounded bg-muted" :style="{ width: column.width === 'auto' ? '3rem' : '70%' }" />
              </td>
            </tr>
          </template>

          <template v-else>
            <tr
              v-for="row in rows"
              :key="row.id"
              :class="[
                'border-b border-border/40 transition-colors duration-700 last:border-0 hover:bg-muted/40',
                flashing.has(row.id) ? 'bg-amber-400/15 duration-0 dark:bg-amber-300/10' : '',
                isSelected(row.original) ? 'bg-primary/[0.04]' : '',
              ]"
            >
              <td v-if="props.selectable" class="w-px px-3 py-3">
                <input
                  type="checkbox"
                  class="size-3.5 cursor-pointer accent-primary"
                  :checked="isSelected(row.original)"
                  :aria-label="`选择第 ${row.index + 1} 行`"
                  @change="toggleRow(row.original)"
                >
              </td>
              <td
                v-for="cell in row.getAllCells()"
                :key="cell.id"
                :class="[
                  'px-4 py-3',
                  cellClass(columnFor(cell.column.id)),
                  widthClass(columnFor(cell.column.id)),
                  hideClass(columnFor(cell.column.id)),
                ]"
              >
                <slot
                  :name="`cell-${cell.column.id}`"
                  :row="row.original"
                  :value="valueOf(cell.column.id, row.original)"
                >
                  {{ display(cell.column.id, row.original) }}
                </slot>
              </td>
            </tr>

            <tr v-if="rows.length === 0">
              <td :colspan="colSpan" class="h-28 px-4 text-center text-sm text-muted-foreground">
                <slot name="empty">{{ props.emptyText }}</slot>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>
