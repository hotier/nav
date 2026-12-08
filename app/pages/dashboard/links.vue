<template>
  <div class="flex h-[calc(100dvh-2.5rem)] flex-col gap-4 overflow-hidden">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-foreground font-display">链接管理</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          共 {{ total }} 个链接<span v-if="hasFilters"> · 筛选出 {{ displayed.length }} 个</span>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          variant="soft"
          color="neutral"
          icon="i-lucide-refresh-cw"
          :loading="pending"
          aria-label="刷新"
          @click="refreshLinks()"
        />
        <UButton icon="i-lucide-plus" @click="openCreate">新增链接</UButton>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="搜索标题、网址或分类"
        class="w-full sm:w-64"
      />
      <USelect v-model="categoryFilter" :items="categoryFilterItems" :leading-icon="categoryFilterIcon" class="w-40" />
      <USelect v-model="visibility" :items="visibilityItems" class="w-32" />
      <USelect v-model="sort" :items="sortItems" class="w-36" />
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

    <div class="min-h-0 flex-1">
    <DataTable
      v-model:selected="selectedIds"
      :columns="columns"
      :data="displayed"
      row-key="id"
      selectable
      sticky-header
      :loading="pending"
      :loading-rows="6"
      :min-width="880"
      body-height="fill"
      class="h-full"
      empty-text="还没有链接"
      @update:selected="onSelectionChange"
    >
      <template #cell-link="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <span class="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-muted/60">
            <img
              v-if="row.favicon"
              :src="row.favicon.startsWith('/') ? row.favicon : proxyImageUrl(row.favicon, 64)"
              alt=""
              class="h-5 w-5 object-contain"
              loading="lazy"
            >
            <UIcon v-else name="i-lucide-bookmark" class="h-4 w-4 text-muted-foreground" />
          </span>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <a
                :href="row.url"
                target="_blank"
                rel="noopener noreferrer"
                class="truncate text-sm font-medium text-foreground hover:text-primary"
              >
                {{ row.title }}
              </a>
              <UIcon v-if="row.isPinned" name="i-lucide-pin" class="h-3.5 w-3.5 shrink-0 rotate-45 text-primary" />
            </div>
            <p class="truncate text-xs text-muted-foreground">{{ row.url }}</p>
          </div>
        </div>
      </template>

      <template #cell-category="{ row }">
        <span class="inline-flex max-w-[10rem] items-center gap-1.5 text-xs text-muted-foreground">
          <DynamicIcon :name="row.category?.icon || 'Folder'" class-name="h-3.5 w-3.5 shrink-0" />
          <span class="truncate">{{ row.category?.name || "未分类" }}</span>
        </span>
      </template>

      <template #cell-owner="{ row }">
        <span class="block max-w-[8rem] truncate text-xs text-muted-foreground">
          {{ row.userId === currentUserId ? "我" : row.user?.name || row.user?.username || "—" }}
        </span>
      </template>

      <template #cell-visibility="{ row }">
        <StatusBadge v-if="row.isHidden" color="error">已隐藏</StatusBadge>
        <StatusBadge v-else-if="row.isPrivate" color="warning">私有</StatusBadge>
        <StatusBadge v-else color="success">公开</StatusBadge>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="text-xs tabular-nums text-muted-foreground">{{ formatDate(row.createdAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <UDropdownMenu :items="rowMenu(row)" :content="{ align: 'end' }">
          <UButton
            variant="ghost"
            color="neutral"
            size="xs"
            square
            icon="i-lucide-ellipsis"
            aria-label="链接操作"
          />
        </UDropdownMenu>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-bookmark-x"
          :title="hasFilters ? '没有符合条件的链接' : '还没有链接'"
          :description="hasFilters ? '调整筛选条件后重试' : '点击右上角「新增链接」开始添加'"
        />
      </template>
    </DataTable>
    </div>

    <MorphModal
      v-model:open="formOpen"
      :title="editingLink ? '编辑链接' : '新增链接'"
      :ui="{ content: 'max-w-2xl' }"
    >
      <template #body>
        <LinkForm
          :key="editingLink?.id || 'new'"
          :initial-data="initialFormData"
          :categories="flatCategories"
          :is-submitting="submitting"
          :is-edit="!!editingLink"
          :submit-label="editingLink ? '保存修改' : '创建链接'"
          @submit="handleSubmit"
          @cancel="formOpen = false"
        />
      </template>
    </MorphModal>

    <ConfirmDialog
      :open="deleteOpen"
      title="删除链接"
      confirm-label="确认删除"
      :loading="deleting"
      :impact="deleteTarget ? [`将删除「${deleteTarget.title}」`] : []"
      irreversible
      @update:open="(v) => { if (!v) deleteTarget = null }"
      @confirm="confirmDelete"
    />

    <!-- 所有批量操作统一走这一个确认框 -->
    <ConfirmDialog
      :open="batchConfirmOpen"
      :title="batchConfirmMeta?.title ?? '批量操作'"
      :confirm-label="batchConfirmMeta?.label ?? '确认'"
      :loading="batchConfirm.loading"
      :impact="batchConfirmMeta?.impact ?? []"
      :irreversible="batchConfirmMeta?.irreversible ?? false"
      :danger="batchConfirm.kind === 'delete'"
      @update:open="(v) => { if (!v) batchConfirmOpen = false }"
      @confirm="confirmBatchAction"
    />

    <!-- 批量移动：在弹窗内选择目标分类 -->
    <MorphModal v-model:open="moveOpen" title="移动链接到分类" :ui="{ content: 'max-w-md' }">
      <template #body>
        <div class="space-y-3">
          <p class="text-sm text-muted-foreground">
            将选中的 <span class="font-medium text-foreground">{{ selectedCount }}</span> 个链接移动到：
          </p>
          <USelect
            v-model="batchCategory"
            :items="batchCategoryItems"
            :leading-icon="batchCategoryIcon"
            placeholder="选择目标分类"
            class="w-full"
          />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="ghost" @click="moveOpen = false">取消</UButton>
          <UButton :disabled="!batchCategory" :loading="batchConfirm.loading" @click="confirmBatchMove">
            移动
          </UButton>
        </div>
      </template>
    </MorphModal>

    <!--
      批量操作栏：固定在视口底部（sticky），长列表滚动时也始终可操作。
      撤销入口已集成进 toast，这里只保留选中态与操作按钮。
    -->
    <div
      v-if="selectedCount > 0"
      class="sticky bottom-0 z-30 mt-4 rounded-2xl border border-border bg-card/95 p-3 shadow-lg shadow-black/5 backdrop-blur-md"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-medium text-primary">已选择 {{ selectedCount }} 项</span>
        <div class="ml-auto flex flex-wrap items-center gap-2">
          <UButton size="xs" variant="soft" color="success" icon="i-lucide-globe" @click="requestBatchVisibility(false)">
            设为公开
          </UButton>
          <UButton size="xs" variant="soft" color="warning" icon="i-lucide-lock" @click="requestBatchVisibility(true)">
            设为私有
          </UButton>
          <UButton size="xs" variant="soft" color="neutral" icon="i-lucide-pin" @click="requestBatchPin(true)">
            置顶
          </UButton>
          <UButton size="xs" variant="soft" color="neutral" icon="i-lucide-pin-off" @click="requestBatchPin(false)">
            取消置顶
          </UButton>
          <UButton size="xs" variant="soft" color="neutral" icon="i-lucide-folder-input" @click="openBatchMove">
            移动
          </UButton>
          <UButton size="xs" variant="soft" color="error" icon="i-lucide-trash-2" @click="requestBatchDelete">
            删除
          </UButton>
          <UButton size="xs" variant="ghost" color="neutral" icon="i-lucide-x" @click="clearSelection">
            取消选择
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Category, Link as LinkType, LinkFormData, SessionUser } from "~~/shared/types";
import type { DataTableColumn } from "~/components/ui/data-table/types";
import DataTable from "~/components/ui/data-table/DataTable.vue";

definePageMeta({ middleware: "auth", layout: "dashboard" });

type LinkRow = LinkType & {
  user?: { id: string; name: string | null; username: string | null; image: string | null };
};

/** 可乐观更新的字段子集 */
type LinkPatch = Partial<
  Pick<LinkType, "title" | "url" | "altUrl" | "description" | "favicon" | "categoryId" | "isPrivate" | "isPinned">
>;

/** 表格列：拖拽手柄挂在「链接」列，操作列只留一个「⋯」菜单 */
const columns: DataTableColumn<LinkRow>[] = [
  { id: "link", key: "title", header: "链接", width: "full" },
  { id: "category", header: "分类", width: "auto" },
  { id: "owner", header: "创建者", width: "auto", hideBelow: "lg" },
  { id: "visibility", header: "可见性", width: "auto" },
  { id: "createdAt", key: "createdAt", header: "创建时间", width: "auto", sortable: true },
  { id: "actions", header: "操作", width: "auto", align: "end" },
];

const requestFetch = useRequestFetch();
const toast = useAppToast();
const { notify } = useDataSync();

const queryCache = useQueryCache();

const { data: sessionData } = useQuery({
  key: qk.session(),
  query: () =>
    withFallback(
      requestFetch<{ user: SessionUser | null }>("/api/auth/session"),
      { user: null },
    ),
});

const currentUserId = computed(() => sessionData.value?.user?.id ?? "");
const isAdmin = computed(() => sessionData.value?.user?.role === "admin");

const { data: linkData, status } = useQuery({
  key: qk.manageLinks(),
  query: () =>
    withFallback(
      requestFetch<{ data: LinkType[]; total: number }>(
        "/api/links?page=1&pageSize=1000&scope=manage&sort=recent",
      ),
      { data: [], total: 0 },
    ),
});
const pending = computed(() => status.value === "pending");
const refreshLinks = () => queryCache.invalidateQueries({ key: ["links"] });

const { data: categoryData } = useQuery({
  key: qk.manageCategories(),
  query: () =>
    withFallback(
      requestFetch<Category[]>("/api/categories?scope=manage&forSelector=true"),
      [] as Category[],
    ),
});

const items = computed<LinkType[]>(() => linkData.value?.data ?? []);
const total = computed(() => linkData.value?.total ?? items.value.length);

const topCategories = computed(() => (categoryData.value ?? []).filter((category) => !category.parentId));

const flatCategories = computed(() =>
  topCategories.value.flatMap((category) => [
    { id: category.id, name: category.name, icon: categoryIconName(category.icon) },
    ...(category.children ?? []).map((child) => ({
      id: child.id,
      name: `${category.name} / ${child.name}`,
      icon: categoryIconName(child.icon),
    })),
  ]),
);

const search = ref("");
const categoryFilter = ref("all");
const visibility = ref("all");
const sort = ref("recent");
const batchCategory = ref("");

const hasFilters = computed(
  () => !!search.value.trim() || categoryFilter.value !== "all" || visibility.value !== "all",
);

const categoryFilterItems = computed(() => [
  { label: "全部分类", value: "all", icon: "i-lucide-layers" },
  ...flatCategories.value.map((category) => ({
    label: category.name,
    value: category.id,
    icon: category.icon,
  })),
]);

const batchCategoryItems = computed(() =>
  flatCategories.value.map((category) => ({
    label: category.name,
    value: category.id,
    icon: category.icon,
  })),
);

/** 分类筛选 / 批量移动：收起状态也显示当前选中分类的图标 */
const categoryFilterIcon = computed(
  () => categoryFilterItems.value.find((item) => item.value === categoryFilter.value)?.icon,
);
const batchCategoryIcon = computed(
  () => batchCategoryItems.value.find((item) => item.value === batchCategory.value)?.icon,
);

const visibilityItems = [
  { label: "全部可见性", value: "all" },
  { label: "仅公开", value: "public" },
  { label: "仅私有", value: "private" },
];

const sortItems = [
  { label: "最近创建", value: "recent" },
  { label: "最早创建", value: "oldest" },
  { label: "标题 A-Z", value: "title" },
];

const displayed = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  const list = items.value.filter((link) => {
    if (keyword) {
      const haystack = `${link.title} ${link.url} ${link.description ?? ""} ${link.category?.name ?? ""}`;
      if (!haystack.toLowerCase().includes(keyword)) return false;
    }
    if (categoryFilter.value !== "all" && link.categoryId !== categoryFilter.value) return false;
    if (visibility.value === "public" && (link.isPrivate || link.isHidden)) return false;
    if (visibility.value === "private" && !link.isPrivate) return false;
    return true;
  });

  const pinnedFirst = (list: LinkType[]) =>
    [...list].sort((a, b) => Number(b.isPinned) - Number(a.isPinned));

  const sorted = pinnedFirst(list);
  if (sort.value === "oldest") {
    return sorted.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return Number(b.isPinned) - Number(a.isPinned);
      return +new Date(a.createdAt) - +new Date(b.createdAt);
    });
  }
  if (sort.value === "title") {
    return sorted.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return Number(b.isPinned) - Number(a.isPinned);
      return a.title.localeCompare(b.title, "zh-Hans-CN");
    });
  }
  return sorted.sort((a, b) => {
    if (a.isPinned !== b.isPinned) return Number(b.isPinned) - Number(a.isPinned);
    return +new Date(b.createdAt) - +new Date(a.createdAt);
  });
});

const selectedIds = ref<string[]>([]);
const selectedCount = computed(() => selectedIds.value.length);

const selected = computed(() => new Set(selectedIds.value));

function onSelectionChange(ids: string[]) {
  selectedIds.value = ids;
}

function clearSelection() {
  selectedIds.value = [];
}

function resetFilters() {
  search.value = "";
  categoryFilter.value = "all";
  visibility.value = "all";
  sort.value = "recent";
}

function errorMessage(error: unknown, fallback: string): string {
  return (error as { data?: { error?: string } })?.data?.error || fallback;
}

const formOpen = ref(false);
const editingLink = ref<LinkType | null>(null);
const submitting = ref(false);

const initialFormData = computed<Partial<LinkFormData> | undefined>(() => {
  const link = editingLink.value;
  if (!link) return undefined;
  return {
    title: link.title,
    url: link.url,
    altUrl: link.altUrl ?? "",
    description: link.description ?? "",
    favicon: link.favicon ?? "",
    categoryId: link.categoryId,
    isPrivate: link.isPrivate,
    isPinned: link.isPinned,
  };
});

function openCreate() {
  editingLink.value = null;
  formOpen.value = true;
}

function openEdit(link: LinkType) {
  editingLink.value = link;
  formOpen.value = true;
}

async function handleSubmit(data: LinkFormData) {
  submitting.value = true;
  const cached = readCachedLinks();
  const category = flatCategories.value.find((c) => c.id === data.categoryId);
  const categoryRef = category
    ? { id: category.id, name: category.name, icon: category.icon ?? null }
    : undefined;

  // 用于乐观展示的字段（和列表列相关）
  const displayPatch = {
    title: data.title,
    url: data.url,
    altUrl: data.altUrl || null,
    description: data.description || null,
    favicon: data.favicon || null,
    categoryId: data.categoryId,
    isPrivate: data.isPrivate,
    isPinned: data.isPinned ?? false,
    category: categoryRef,
  };

  // ---------- 更新：先改缓存，PUT 后静默，失败回滚 ----------
  if (editingLink.value) {
    const id = editingLink.value.id;
    const previous = cached.find((l) => l.id === id);
    const rollback: LinkPatch = {};
    if (previous) {
      for (const key of Object.keys(displayPatch) as Array<keyof typeof displayPatch>) {
        (rollback as Record<string, unknown>)[key] = previous[key as keyof LinkType];
      }
    }

    patchCache([id], displayPatch as LinkPatch);
    formOpen.value = false;

    try {
      await $fetch(`/api/links/${id}`, { method: "PUT", body: data });
      notify("Link");
      toast.success("链接已更新");
    } catch (error) {
      restoreCache([{ id, patch: rollback }]);
      toast.error(errorMessage(error, "保存失败，已恢复原值"));
    } finally {
      submitting.value = false;
    }
    return;
  }

  // ---------- 创建：先插入临时行，POST 后替换为真实行，失败移除 ----------
  const tempId = `optimistic-${Date.now()}`;
  const now = new Date().toISOString();
  const tempRow: LinkType = {
    id: tempId,
    title: data.title || data.url,
    url: data.url,
    altUrl: data.altUrl || null,
    description: data.description || null,
    favicon: data.favicon || null,
    categoryId: data.categoryId,
    userId: currentUserId.value,
    isPrivate: data.isPrivate,
    isHidden: false,
    isPinned: data.isPinned ?? false,
    sortOrder: -1,
    status: "active",
    createdAt: now,
    updatedAt: now,
    category: categoryRef,
  };

  queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.manageLinks(), (old) => {
    if (!old) return { data: [tempRow], total: 1 };
    return { ...old, data: [tempRow, ...old.data], total: old.total + 1 };
  });
  formOpen.value = false;

  try {
    const created = await $fetch<LinkType>("/api/links", { method: "POST", body: data });
    // 用真实行替换临时行
    queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.manageLinks(), (old) => {
      if (!old) return old as never;
      return {
        ...old,
        data: old.data.map((link) =>
          link.id === tempId ? { ...created, category: created.category ?? categoryRef } : link,
        ),
      };
    });
    notify("Link");
    toast.success("链接已创建");
  } catch (error) {
    // 移除临时行
    queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.manageLinks(), (old) => {
      if (!old) return old as never;
      return {
        ...old,
        data: old.data.filter((link) => link.id !== tempId),
        total: Math.max(0, old.total - 1),
      };
    });
    toast.error(errorMessage(error, "保存失败"));
  } finally {
    submitting.value = false;
  }
}

const deleteTarget = ref<LinkType | null>(null);
const deleteOpen = computed({
  get: () => !!deleteTarget.value,
  set: (value: boolean) => {
    if (!value) deleteTarget.value = null;
  },
});
const deleting = ref(false);

function requestDelete(link: LinkType) {
  deleteTarget.value = link;
}

async function confirmDelete() {
  const link = deleteTarget.value;
  if (!link) return;
  deleting.value = true;
  try {
    await $fetch(`/api/links/${link.id}`, { method: "DELETE" });
    toast.success("链接已删除");
    deleteTarget.value = null;
    selectedIds.value = selectedIds.value.filter((id) => id !== link.id);
    await refreshLinks();
    notify("Link");
  } catch (error) {
    toast.error(errorMessage(error, "删除失败"));
  } finally {
    deleting.value = false;
  }
}

/**
 * 写库函数。
 *
 * 单独抽成函数：Nuxt 的 `$fetch` 对模板字面量路径会做深度类型推导，
 * 直接写在对象字面量的箭头函数里会触发 TS2321（类型比较栈过深）。
 */
async function putLinkField(id: string, body: Record<string, unknown>): Promise<void> {
  const path = `/api/links/${id}`;
  await $fetch(path, { method: "PUT", body });
}

/* ---------------------- 乐观更新：本地先改，撤销窗口后才写库 ---------------------- */

/**
 * 乐观写入的核心思路
 *
 * 直接改查询缓存（`setQueryData`），不再维护 overlay 层：
 *   - 写库成功后**只做校验**，不 invalidate/refetch，避免「本地已变 → 刷新又变一次」的重复动画
 *   - 写库失败才回滚本地 + 弹 error toast
 *
 * 撤销：从缓存里恢复旧值（纯本地，不发请求）。
 */

/** 取当前缓存里的链接列表 */
function readCachedLinks(): LinkType[] {
  return queryCache.getQueryData<{ data: LinkType[]; total: number }>(qk.manageLinks())?.data ?? items.value;
}

/** 把补丁写进查询缓存 */
function patchCache(ids: string[], patch: LinkPatch) {
  const idSet = new Set(ids);
  queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.manageLinks(), (old) => {
    if (!old) return old as never;
    return {
      ...old,
      data: old.data.map((link) => (idSet.has(link.id) ? { ...link, ...patch } : link)),
    };
  });
}

/** 用指定值覆盖缓存里某条链接的字段（回滚用） */
function restoreCache(entries: Array<{ id: string; patch: LinkPatch }>) {
  if (entries.length === 0) return;
  const map = new Map(entries.map((e) => [e.id, e.patch]));
  queryCache.setQueryData<{ data: LinkType[]; total: number }>(qk.manageLinks(), (old) => {
    if (!old) return old as never;
    return {
      ...old,
      data: old.data.map((link) => {
        const patch = map.get(link.id);
        return patch ? { ...link, ...patch } : link;
      }),
    };
  });
}

/** id → 待写库的计时器 */
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * 统一的乐观写操作。
 *
 * 流程：
 *   1. 立刻把补丁写进查询缓存（UI 立即生效，不触发骨架屏/闪烁）
 *   2. toast 给出撤销入口，计时器 = UNDO_WINDOW_MS
 *   3. 撤销 → 用旧值覆盖缓存，不发任何请求
 *   4. 计时器走完 → PUT 写库
 *      - 成功：静默（缓存已是目标值，无需 refetch，也就没有第二次动画）
 *      - 失败：回滚缓存 + 弹 error toast
 *
 * @param ids     受影响的链接 id
 * @param patch   要写入的字段
 * @param message toast 标题
 */
function optimisticUpdate(ids: string[], patch: LinkPatch, message: string) {
  if (ids.length === 0) return;

  // 记录回滚所需的旧值
  const cached = readCachedLinks();
  const rollback = ids
    .map((id) => {
      const link = cached.find((l) => l.id === id);
      if (!link) return null;
      const previous: LinkPatch = {};
      for (const key of Object.keys(patch) as Array<keyof LinkPatch>) {
        (previous as Record<string, unknown>)[key] = link[key as keyof LinkType];
      }
      return { id, patch: previous };
    })
    .filter((x): x is { id: string; patch: LinkPatch } => x !== null);

  // 1. 立刻改本地
  patchCache(ids, patch);

  // 2. 起计时器
  for (const id of ids) {
    const existing = pendingTimers.get(id);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      void commitPending(id, patch, rollback.find((r) => r.id === id)?.patch ?? {});
    }, UNDO_WINDOW_MS);
    pendingTimers.set(id, timer);
  }

  clearSelection();

  // 3. 撤销：纯本地回滚
  toast.withUndo(
    message,
    () => {
      for (const id of ids) {
        const timer = pendingTimers.get(id);
        if (timer) {
          clearTimeout(timer);
          pendingTimers.delete(id);
        }
      }
      restoreCache(rollback);
    },
    {
      // 4. 提前关闭 toast（× / 滑动）= 放弃撤销 → 立即写库，不等计时器
      onDismiss: () => {
        for (const entry of rollback) {
          const timer = pendingTimers.get(entry.id);
          if (timer) {
            clearTimeout(timer);
            pendingTimers.delete(entry.id);
          }
          void commitPending(entry.id, patch, entry.patch);
        }
      },
    },
  );
}

/**
 * 计时器到点：把补丁真正写进数据库。
 *
 * 成功后**不刷新**：缓存里已经是目标值，再 invalidate 会让行闪烁一次，
 * 用户会看到「刚才变过一次，现在又变一次」。只有失败才回滚 + 提示。
 */
async function commitPending(id: string, patch: LinkPatch, rollback: LinkPatch) {
  pendingTimers.delete(id);
  try {
    await putLinkField(id, patch);
    notify("Link");
  } catch (error) {
    restoreCache([{ id, patch: rollback }]);
    toast.error(errorMessage(error, "保存失败，已恢复原值"));
  }
}

/** 离开页面前清掉所有计时器，避免卸载后仍在后台发请求 */
onBeforeUnmount(() => {
  for (const timer of pendingTimers.values()) clearTimeout(timer);
  pendingTimers.clear();
});

/* ---------------------- 批量操作确认（全部先弹确认框） ---------------------- */

/** 确认框状态：一次性描述「哪个批量操作、影响多少条」 */
type BatchKind = "public" | "private" | "pin" | "unpin" | "delete";

const batchConfirm = ref<{ kind: BatchKind | null; loading: boolean }>({ kind: null, loading: false });

/** 目标分类名称（确认框文案用） */
const batchCategoryName = computed(
  () => batchCategoryItems.value.find((item) => item.value === batchCategory.value)?.label ?? "",
);

const batchConfirmMeta = computed(() => {
  const kind = batchConfirm.value.kind;
  const count = selectedCount.value;
  const map: Record<BatchKind, { title: string; label: string; impact: string[]; irreversible?: boolean }> = {
    public: {
      title: "批量设为公开",
      label: "设为公开",
      impact: [`将把选中的 ${count} 个链接设为公开`],
    },
    private: {
      title: "批量设为私有",
      label: "设为私有",
      impact: [`将把选中的 ${count} 个链接设为私有（仅自己可见）`],
    },
    pin: {
      title: "批量置顶",
      label: "置顶",
      impact: [`将把选中的 ${count} 个链接置顶`],
    },
    unpin: {
      title: "批量取消置顶",
      label: "取消置顶",
      impact: [`将取消选中 ${count} 个链接的置顶`],
    },
    delete: {
      title: "批量删除链接",
      label: "确认删除",
      impact: [`将删除选中的 ${count} 个链接`, "链接会连同其排序位置一起移除"],
      irreversible: true,
    },
  };
  return kind ? map[kind] : null;
});

const batchConfirmOpen = computed({
  get: () => batchConfirm.value.kind !== null,
  set: (open: boolean) => {
    if (!open) batchConfirm.value = { kind: null, loading: false };
  },
});

function requestBatch(kind: BatchKind) {
  if (selectedCount.value === 0) return;
  batchConfirm.value = { kind, loading: false };
}

function requestBatchVisibility(isPrivate: boolean) {
  requestBatch(isPrivate ? "private" : "public");
}

function requestBatchPin(isPinned: boolean) {
  requestBatch(isPinned ? "pin" : "unpin");
}

/** 批量移动弹窗 */
const moveOpen = ref(false);

function openBatchMove() {
  if (selectedCount.value === 0) return;
  batchCategory.value = "";
  moveOpen.value = true;
}

async function confirmBatchMove() {
  if (!batchCategory.value) return;
  const ids = displayed.value.filter((link) => selected.value.has(link.id)).map((link) => link.id);
  if (ids.length === 0) {
    moveOpen.value = false;
    return;
  }
  const categoryId = batchCategory.value;
  const categoryName = batchCategoryName.value;
  const categoryRef = flatCategories.value.find((c) => c.id === categoryId);

  // 记录旧分类用于失败回滚
  const cached = readCachedLinks();
  const rollback = ids
    .map((id) => {
      const link = cached.find((l) => l.id === id);
      return link ? { id, patch: { categoryId: link.categoryId, category: link.category } as LinkPatch } : null;
    })
    .filter((x): x is { id: string; patch: LinkPatch } => x !== null);

  // 立即乐观改本地（列表马上显示新分类）
  patchCache(ids, {
    categoryId,
    category: categoryRef
      ? { id: categoryRef.id, name: categoryRef.name, icon: categoryRef.icon ?? null }
      : undefined,
  } as LinkPatch);

  batchConfirm.value.loading = true;
  moveOpen.value = false;
  batchCategory.value = "";

  try {
    // 立即写库（不走 10s 撤销延迟，避免「界面变了但库里没变、一刷新打回原形」）
    await Promise.all(ids.map((id) => putLinkField(id, { categoryId })));
    clearSelection();
    notify("Link");
    toast.success(`已移动 ${ids.length} 个链接到「${categoryName}」`);
  } catch (error) {
    // 失败回滚本地
    restoreCache(rollback);
    toast.error(errorMessage(error, "移动失败，已恢复原分类"));
  } finally {
    batchConfirm.value.loading = false;
  }
}

function requestBatchDelete() {
  requestBatch("delete");
}

/** 确认后按 kind 分发（除删除外全部走乐观更新，撤销不发请求） */
async function confirmBatchAction() {
  const kind = batchConfirm.value.kind;
  if (!kind) return;

  batchConfirm.value.loading = true;
  try {
    const ids = displayed.value.filter((link) => selected.value.has(link.id)).map((link) => link.id);
    if (ids.length === 0) return;

    switch (kind) {
      case "public":
        optimisticUpdate(ids, { isPrivate: false }, `已设为公开 ${ids.length} 个链接`);
        break;
      case "private":
        optimisticUpdate(ids, { isPrivate: true }, `已设为私有 ${ids.length} 个链接`);
        break;
      case "pin":
        optimisticUpdate(ids, { isPinned: true }, `已置顶 ${ids.length} 个链接`);
        break;
      case "unpin":
        optimisticUpdate(ids, { isPinned: false }, `已取消置顶 ${ids.length} 个链接`);
        break;
      case "delete":
        await confirmBatchDelete();
        break;
      default:
        break;
    }
  } finally {
    batchConfirm.value = { kind: null, loading: false };
  }
}

async function confirmBatchDelete() {
  deleting.value = true;
  const targets = displayed.value.filter((link) => selected.value.has(link.id));
  const remaining = new Set(selectedIds.value);

  type CreateSnapshot = {
    title: string;
    url: string;
    altUrl: string;
    description: string;
    favicon: string;
    categoryId: string;
    isPrivate: boolean;
    isPinned: boolean;
  };

  const snapshots = new Map<string, CreateSnapshot>();
  const successIds: string[] = [];
  let ok = 0;

  for (const link of targets) {
    snapshots.set(link.id, {
      title: link.title,
      url: link.url,
      altUrl: link.altUrl ?? "",
      description: link.description ?? "",
      favicon: link.favicon ?? "",
      categoryId: link.categoryId,
      isPrivate: link.isPrivate,
      isPinned: link.isPinned,
    });

    try {
      await $fetch(`/api/links/${link.id}`, { method: "DELETE" });
      remaining.delete(link.id);
      successIds.push(link.id);
      ok += 1;
    } catch {
      // 单个失败继续
    }
  }

  selectedIds.value = [...remaining];
  deleting.value = false;

  await refreshLinks();
  notify("Link");

  if (ok > 0) {
    toast.withUndo(`已删除 ${ok} 个链接`, async () => {
      let restored = 0;
      let restoreFailed = 0;

      for (const id of successIds) {
        const snap = snapshots.get(id);
        if (!snap) continue;
        try {
          await $fetch("/api/links", {
            method: "POST",
            body: {
              title: snap.title,
              url: snap.url,
              altUrl: snap.altUrl,
              description: snap.description,
              favicon: snap.favicon,
              categoryId: snap.categoryId,
              isPrivate: snap.isPrivate,
              isPinned: snap.isPinned,
            },
          });
          restored += 1;
        } catch {
          restoreFailed += 1;
        }
      }

      await refreshLinks();
      notify("Link");

      if (restoreFailed > 0) toast.error(`${restoreFailed} 个撤销失败（可能已存在重复链接）`);
      return restored;
    });
  }
}

/** 操作列菜单：编辑 / 置顶 / 可见性 / 删除 */
function rowMenu(row: LinkRow): DropdownMenuItem[][] {
  const items: DropdownMenuItem[][] = [
    [
      { label: "编辑", icon: "i-lucide-square-pen", onSelect: () => openEdit(row) },
      {
        label: row.isPinned ? "取消置顶" : "置顶",
        icon: row.isPinned ? "i-lucide-pin-off" : "i-lucide-pin",
        onSelect: () => void patchLink(row, { isPinned: !row.isPinned }, row.isPinned ? "已取消置顶" : "已置顶"),
      },
    ],
    [
      {
        label: row.isPrivate ? "设为公开" : "设为私有",
        icon: row.isPrivate ? "i-lucide-globe" : "i-lucide-lock",
        onSelect: () => void patchLink(row, { isPrivate: !row.isPrivate }, row.isPrivate ? "已设为公开" : "已设为私有"),
      },
    ],
  ];

  if (isAdmin.value || row.userId === currentUserId.value) {
    items.push([
      {
        label: "删除",
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => requestDelete(row),
      },
    ]);
  }

  return items;
}

/** 单条字段快速回写（置顶 / 可见性）：同样走乐观更新，撤销不发请求 */
function patchLink(row: LinkRow, patch: LinkPatch, message: string) {
  optimisticUpdate([row.id], patch, message);
}

function formatDate(value: string | Date): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
}
</script>
