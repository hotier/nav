<script setup lang="ts" generic="TRow extends DataTableRow">
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import type { DataTableAriaSort, DataTableColumn, DataTableProps, DataTableRow } from "./types";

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
  bodyHeight: undefined,
  draggable: false,
  dragDisabled: false,
  dragKey: undefined,
});

const emit = defineEmits<{ "update:selected": [ids: string[]]; reorder: [ids: string[]] }>();

// ---------------------------- manual search/filter ----------------------------
const searchId = useId();
const query = ref("");

function normalize(v: unknown): string {
  if (v == null) return "";
  return String(v);
}

const filterColumns = computed(() => props.columns.filter((c) => c.key));

const filteredData = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return props.data;
  const cols = filterColumns.value;
  if (cols.length === 0) return props.data;

  return props.data.filter((row) => {
    for (const col of cols) {
      const val = row[col.key as keyof TRow];
      const s = normalize(val).toLowerCase();
      if (s.includes(q)) return true;
    }
    return false;
  });
});

function onSearch(event: Event) {
  const target = event.target as HTMLInputElement | null;
  query.value = target?.value ?? "";
}

// ---------------------------- sorting (manual) ----------------------------
type SortDir = "asc" | "desc" | "none";
const sortState = ref<{ id: string; dir: SortDir }>({ id: "", dir: "none" });

function toggleSort(column: DataTableColumn<TRow>) {
  const id = column.id ?? (column.key as string) ?? "";
  if (!column.key || column.sortable === false) return;

  if (sortState.value.id !== id) {
    sortState.value = { id, dir: "asc" };
    return;
  }

  if (sortState.value.dir === "asc") sortState.value = { id, dir: "desc" };
  else if (sortState.value.dir === "desc") sortState.value = { id, dir: "none" };
  else sortState.value = { id, dir: "asc" };
}

function compareAlphanumeric(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

const sortedData = computed(() => {
  const { id, dir } = sortState.value;
  if (!id || dir === "none") return filteredData.value;
  const col = props.columns.find((c) => (c.id ?? (c.key as string)) === id);
  if (!col?.key) return filteredData.value;

  const key = col.key as keyof TRow;
  const factor = dir === "asc" ? 1 : -1;

  return [...filteredData.value].sort((ra, rb) => {
    const av = normalize(ra[key]);
    const bv = normalize(rb[key]);
    return factor * compareAlphanumeric(av, bv);
  });
});

function ariaSort(dir: SortDir): DataTableAriaSort {
  if (dir === "asc") return "ascending";
  if (dir === "desc") return "descending";
  return "none";
}

function sortIcon(dir: SortDir): string {
  if (dir === "asc") return "i-lucide-arrow-up";
  if (dir === "desc") return "i-lucide-arrow-down";
  return "i-lucide-arrow-up-down";
}

// ---------------------------- selection ----------------------------
const selectedSet = computed(() => new Set(props.selected));

function rowId(row: TRow): string {
  return String(row[props.rowKey as keyof TRow]);
}

function isSelected(row: TRow): boolean {
  return selectedSet.value.has(rowId(row));
}

function toggleRow(row: TRow): void {
  const id = rowId(row);
  const next = new Set(props.selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  emit("update:selected", [...next]);
}

const visibleIds = computed(() => sortedData.value.map((r) => rowId(r)));

const allSelected = computed(
  () => visibleIds.value.length > 0 && visibleIds.value.every((id) => selectedSet.value.has(id)),
);
const someSelected = computed(
  () => visibleIds.value.some((id) => selectedSet.value.has(id)) && !allSelected.value,
);

function toggleAll(): void {
  if (allSelected.value) {
    const next = new Set(props.selected);
    for (const id of visibleIds.value) next.delete(id);
    emit("update:selected", [...next]);
    return;
  }
  const next = new Set(props.selected);
  for (const id of visibleIds.value) next.add(id);
  emit("update:selected", [...next]);
}

// ---------------------------- flashChanges ----------------------------
const FLASH_MS = 900;
const flashUntil = ref(new Map<string, number>());
const flashing = computed(() => new Set(flashUntil.value.keys()));
let previous = new Map<string, string>();
let sweepTimer: ReturnType<typeof setTimeout> | null = null;

function schedule(): void {
  if (sweepTimer) clearTimeout(sweepTimer);
  const values = [...flashUntil.value.values()];
  if (values.length === 0) return;
  const soonest = Math.min(...values);
  const delay = Math.max(0, soonest - Date.now());
  sweepTimer = setTimeout(() => {
    sweepTimer = null;
    const now = Date.now();
    const next = new Map([...flashUntil.value].filter(([, until]) => until > now));
    flashUntil.value = next;
    if (next.size > 0) schedule();
  }, delay);
}

function sweepStop() {
  if (sweepTimer) clearTimeout(sweepTimer);
  sweepTimer = null;
}

onBeforeUnmount(() => sweepStop());

watch(
  () => props.data,
  (rows_) => {
    const current = new Map(
      rows_.map((row) => [String(row[props.rowKey as keyof TRow]), JSON.stringify(row)]),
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

const colSpan = computed(() => props.columns.length + (props.selectable ? 1 : 0));

function columnId(column: DataTableColumn<TRow>): string {
  return column.id ?? (column.key as string) ?? "";
}

function resolveDisplay(col: DataTableColumn<TRow>, row: TRow): string {
  if (!col.key) return "";
  const value = row[col.key as keyof TRow];
  if (col.format) return (col.format as (v: unknown, r: TRow) => string)(value as unknown, row);
  return value == null ? "" : String(value);
}

// ---------------------------- drag reorder ----------------------------
const dragFromId = ref<string | null>(null);
const dragOverId = ref<string | null>(null);
let dragOrderSnapshot: string[] = [];

function onDragStart(id: string) {
  if (!props.draggable || props.dragDisabled) return;
  dragFromId.value = id;
  dragOrderSnapshot = sortedData.value.map((r) => rowId(r));
}

function onDragOver(id: string) {
  if (!props.draggable || props.dragDisabled) return;
  if (dragFromId.value && id !== dragFromId.value) dragOverId.value = id;
}

function onDragEnd() {
  dragFromId.value = null;
  dragOverId.value = null;
}

function onDrop() {
  const from = dragFromId.value;
  const to = dragOverId.value;
  if (!from || !to || from === to) {
    onDragEnd();
    return;
  }
  const next = [...dragOrderSnapshot];
  const fromIdx = next.indexOf(from);
  const toIdx = next.indexOf(to);
  if (fromIdx < 0 || toIdx < 0) {
    onDragEnd();
    return;
  }
  next.splice(fromIdx, 1);
  next.splice(toIdx, 0, from);
  emit("reorder", next);
  onDragEnd();
}

// expose
defineExpose({
  clearSearch: () => {
    query.value = "";
  },
});
</script>

<template>
  <div :class="['flex w-full flex-col gap-3', props.bodyHeight ? 'h-full min-h-0' : '', props.class]">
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

    <div
      :class="[
        'rounded-2xl border border-border bg-card',
        props.bodyHeight === 'fill'
          ? 'min-h-0 flex-1 overflow-auto'
          : props.bodyHeight
            ? 'overflow-auto'
            : 'overflow-x-auto',
      ]"
      :style="props.bodyHeight && props.bodyHeight !== 'fill' ? { maxHeight: props.bodyHeight } : undefined"
    >
      <table
        class="w-full border-separate border-spacing-0 text-sm"
        :style="props.minWidth ? { minWidth: `${props.minWidth}px` } : undefined"
      >
        <caption v-if="props.caption" class="sr-only">{{ props.caption }}</caption>
        <thead :class="props.stickyHeader ? 'sticky top-0 z-10 bg-card' : ''">
          <tr class="border-b border-border/60 bg-muted/40">
            <th v-if="props.selectable" scope="col" class="h-10 w-px px-3">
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
              v-for="col in props.columns"
              :key="columnId(col)"
              scope="col"
              :aria-sort="ariaSort(sortState.id === columnId(col) ? sortState.dir : 'none')"
              :class="[
                'h-10 px-4 text-xs font-medium text-muted-foreground',
                col.align === 'end' ? 'text-right tabular-nums' : 'text-left',
                col.width === 'full' ? 'w-full' : '',
                col.width === 'auto' ? 'w-px whitespace-nowrap' : '',
                col.hideBelow ? `hidden ${col.hideBelow}:table-cell` : '',
              ]"
            >
              <button
                v-if="col.key && col.sortable !== false"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                :class="sortState.id === columnId(col) && sortState.dir !== 'none' ? 'text-foreground' : ''"
                @click="toggleSort(col)"
              >
                {{ col.header }}
                <UIcon :name="sortIcon(sortState.id === columnId(col) ? sortState.dir : 'none')" class="h-3.5 w-3.5" />
              </button>
              <span v-else>
                {{ col.header }}
              </span>
            </th>
          </tr>
        </thead>

        <tbody>
          <template v-if="props.loading">
            <tr v-for="i in props.loadingRows" :key="`sk-${i}`" class="border-b border-border/40 last:border-0">
              <td v-if="props.selectable" class="h-14 px-3">
                <div class="h-3.5 w-3.5 animate-pulse rounded bg-muted" />
              </td>
              <td
                v-for="col in props.columns"
                :key="columnId(col)"
                class="h-14 px-4"
                :class="col.hideBelow ? `hidden ${col.hideBelow}:table-cell` : ''"
              >
                <div class="h-3 animate-pulse rounded bg-muted" :style="{ width: col.width === 'auto' ? '3rem' : '70%' }" />
              </td>
            </tr>
          </template>

          <template v-else>
            <tr
              v-for="row in sortedData"
              :key="rowId(row)"
              :draggable="props.draggable && !props.dragDisabled"
              :class="[
                'group border-b border-border/40 transition-colors duration-300 last:border-0',
                flashing.has(rowId(row)) ? 'bg-amber-400/15' : '',
                isSelected(row) ? 'bg-primary/[0.04]' : '',
                'hover:bg-muted/40',
              ]"
              @dragstart="onDragStart(rowId(row))"
              @dragover.prevent="onDragOver(rowId(row))"
              @dragend="onDragEnd"
              @drop.prevent="onDrop"
            >
              <td v-if="props.selectable" class="w-px px-3 py-3">
                <input
                  type="checkbox"
                  class="size-3.5 cursor-pointer accent-primary"
                  :checked="isSelected(row)"
                  :aria-label="`选择 ${rowId(row)}`"
                  @change="toggleRow(row)"
                >
              </td>

              <td
                v-for="col in props.columns"
                :key="columnId(col)"
                :class="[
                  'px-4 py-3',
                  col.align === 'end' ? 'text-right tabular-nums' : 'text-left',
                  col.width === 'full' ? 'w-full' : '',
                  col.width === 'auto' ? 'w-px whitespace-nowrap' : '',
                  col.hideBelow ? `hidden ${col.hideBelow}:table-cell` : '',
                ]"
              >
                <div v-if="col.dragHandle" class="flex items-center gap-2">
                  <span
                    v-if="props.draggable && !props.dragDisabled"
                    class="drag-handle inline-flex cursor-grab items-center text-muted-foreground active:cursor-grabbing"
                    title="拖拽排序"
                    @mousedown.stop
                  >
                    <UIcon name="i-lucide-grip-vertical" class="h-4 w-4" />
                  </span>
                  <slot
                    :name="`cell-${columnId(col)}`"
                    :row="row"
                    :value="col.key ? row[col.key as keyof TRow] : undefined"
                  >
                    {{ col.key ? resolveDisplay(col, row) : '' }}
                  </slot>
                </div>
                <slot
                  v-else
                  :name="`cell-${columnId(col)}`"
                  :row="row"
                  :value="col.key ? row[col.key as keyof TRow] : undefined"
                >
                  {{ col.key ? resolveDisplay(col, row) : '' }}
                </slot>
              </td>
            </tr>

            <tr v-if="sortedData.length === 0">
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
