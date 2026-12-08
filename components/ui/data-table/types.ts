/** Any object type, including interfaces (which have no index signature). */
export type DataTableRow = object;

export type DataTableAriaSort = "ascending" | "descending" | "none";

export interface DataTableColumn<TRow extends DataTableRow = DataTableRow> {
  /**
   * Row field shown in this column; also names the `#cell-<key>` slot.
   * Omit when the column is virtual (actions, selection) and supply `id`.
   */
  key?: Extract<keyof TRow, string>;
  /** Stable column id. Required for virtual columns, defaults to `key`. */
  id?: string;
  header: string;
  align?: "start" | "end";
  sortable?: boolean;
  /** Hides the column below the given breakpoint (Tailwind prefix). */
  hideBelow?: "sm" | "md" | "lg" | "xl";
  /** Fixed column width; use for shrink-to-content columns. */
  width?: "auto" | "full";
  /** Formats the raw value when no `#cell-<id>` slot is given. */
  format?: (value: TRow[Extract<keyof TRow, string>], row: TRow) => string;
}

export interface DataTableProps<TRow extends DataTableRow = DataTableRow> {
  columns: DataTableColumn<TRow>[];
  data: TRow[];
  /** Field that uniquely identifies a row; used to detect changed rows. */
  rowKey: Extract<keyof TRow, string>;
  /** Shows a search input that filters across every column. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Briefly highlights rows whose values change. */
  flashChanges?: boolean;
  emptyText?: string;
  caption?: string;
  class?: string;
  /** Renders a leading checkbox column; pair with `v-model:selected`. */
  selectable?: boolean;
  /** Selected row ids (rowKey values). */
  selected?: string[];
  /** Keeps the header pinned while the body scrolls. */
  stickyHeader?: boolean;
  /** Shows skeleton rows instead of data. */
  loading?: boolean;
  /** Skeleton row count while loading. */
  loadingRows?: number;
  /** Minimum table width so columns never crush on narrow screens. */
  minWidth?: number;
}

export interface DataTableEmits {
  "update:selected": [ids: string[]];
}
