<template>
  <div class="flex h-[calc(100dvh-2.5rem)] flex-col gap-4 overflow-hidden">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-foreground font-display">分类管理</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          共 {{ topCategories.length }} 个顶级分类<span v-if="childCount"> · {{ childCount }} 个子分类</span>
          <span v-if="search || visibility !== 'all'"> · 筛选出 {{ rows.length }} 行</span>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          variant="soft"
          color="neutral"
          icon="i-lucide-refresh-cw"
          :loading="pending"
          aria-label="刷新"
          @click="refreshCategories()"
        />
        <UButton icon="i-lucide-plus" @click="openCreate()">新增分类</UButton>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="搜索分类名称"
        class="w-full sm:w-64"
      />
      <USelect v-model="visibility" :items="visibilityItems" class="w-32" />
      <UButton
        v-if="search || visibility !== 'all'"
        variant="ghost"
        color="neutral"
        size="sm"
        icon="i-lucide-x"
        @click="search = ''; visibility = 'all'"
      >
        清除筛选
      </UButton>
    </div>

    <div class="min-h-0 flex-1">
    <DataTable
      :columns="columns"
      :data="rows"
      row-key="id"
      sticky-header
      :loading="pending"
      :loading-rows="6"
      :min-width="640"
      body-height="fill"
      class="h-full"
      empty-text="还没有分类"
    >
      <template #cell-name="{ row }">
        <div class="flex min-w-0 items-center gap-2" :class="row.depth === 1 ? 'pl-7' : ''">
          <span
            v-if="row.depth === 1"
            class="h-3 w-3 shrink-0 rounded-bl border-b border-l border-border"
            aria-hidden="true"
          />
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-primary">
            <DynamicIcon :name="row.icon || 'Folder'" class-name="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <div class="truncate text-sm font-medium text-foreground">{{ row.name }}</div>
            <div class="text-xs text-muted-foreground">
              {{ row.depth === 0 ? "顶级分类" : "子分类" }}
            </div>
          </div>
        </div>
      </template>

      <template #cell-linkCount="{ row }">
        <span class="text-sm tabular-nums text-muted-foreground">{{ row.linkCount }}</span>
      </template>

      <template #cell-owner="{ row }">
        <div class="flex items-center gap-1.5">
          <span class="block max-w-[8rem] truncate text-xs text-muted-foreground">{{ row.ownerName }}</span>
          <StatusBadge v-if="row.userId === currentUserId" color="primary">我</StatusBadge>
        </div>
      </template>

      <template #cell-visibility="{ row }">
        <div class="flex flex-wrap items-center gap-1">
          <StatusBadge v-if="row.isHidden" color="error">已隐藏</StatusBadge>
          <StatusBadge :color="row.isPublic ? 'success' : 'warning'">
            {{ row.isPublic ? "公开" : "私有" }}
          </StatusBadge>
        </div>
      </template>

      <template #cell-actions="{ row }">
        <UDropdownMenu v-if="canManage(row)" :items="rowMenu(row)" :content="{ align: 'end' }">
          <UButton
            variant="ghost"
            color="neutral"
            size="xs"
            square
            icon="i-lucide-ellipsis"
            aria-label="分类操作"
          />
        </UDropdownMenu>
        <span v-else class="text-xs text-muted-foreground/60">—</span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-folder-x"
          :title="search || visibility !== 'all' ? '没有符合条件的分类' : '还没有分类'"
          :description="search || visibility !== 'all' ? '调整筛选条件后重试' : '点击右上角「新增分类」开始整理书签'"
        />
      </template>
    </DataTable>
    </div>

    <MorphModal
      v-model:open="formOpen"
      :title="editing ? '编辑分类' : '新增分类'"
      :ui="{ content: 'max-w-lg' }"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSubmit">
          <UFormField label="分类名称" required>
            <UInput v-model="form.name" placeholder="如：开发工具" maxlength="20" class="w-full" />
          </UFormField>

          <UFormField label="图标">
            <IconPicker v-model="form.icon" />
          </UFormField>

          <UFormField label="上级分类">
            <USelect
              v-model="form.parentId"
              :items="parentItems"
              :leading-icon="parentSelectedIcon"
              :disabled="parentLocked"
              class="w-full"
            />
            <p v-if="parentLocked" class="mt-1 text-xs text-muted-foreground">
              该分类已有子分类，不能移动到其他层级
            </p>
          </UFormField>

          <div class="space-y-3 rounded-xl border border-border bg-muted/30 p-3">
            <div class="flex items-center justify-between gap-4">
              <div>
                <p class="text-sm font-medium text-foreground">公开分类</p>
                <p class="text-xs text-muted-foreground">所有登录用户都可以看到并向其中添加链接</p>
              </div>
              <USwitch v-model="form.isPublic" />
            </div>
            <div v-if="isAdmin && editing" class="flex items-center justify-between gap-4">
              <div>
                <p class="text-sm font-medium text-foreground">管理员隐藏</p>
                <p class="text-xs text-muted-foreground">隐藏后普通用户不可见，仅管理员可管理</p>
              </div>
              <USwitch v-model="form.isHidden" />
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" color="neutral" @click="formOpen = false">取消</UButton>
            <UButton type="submit" :loading="submitting">
              {{ editing ? "保存修改" : "创建分类" }}
            </UButton>
          </div>
        </form>
      </template>
    </MorphModal>

    <ConfirmDialog
      :open="deleteOpen"
      title="删除分类"
      confirm-label="确认删除"
      :loading="deleting"
      :impact="deleteImpact"
      irreversible
      @update:open="(v) => { if (!v) deleteTarget = null }"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Category, SessionUser } from "~~/shared/types";
import type { DataTableColumn } from "~/components/ui/data-table/types";
import DataTable from "~/components/ui/data-table/DataTable.vue";

definePageMeta({ middleware: "auth", layout: "dashboard" });

interface RowCategory extends Category {
  depth: 0 | 1;
  linkCount: number;
  childCount: number;
  ownerName: string;
}

/** 表格列：操作列只保留一个「⋯」菜单 */
const columns: DataTableColumn<RowCategory>[] = [
  { id: "name", key: "name", header: "分类", width: "full", sortable: true },
  { id: "linkCount", header: "链接数", width: "auto", align: "end" },
  { id: "owner", header: "创建者", width: "auto", hideBelow: "lg" },
  { id: "visibility", header: "可见性", width: "auto" },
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

const { data: categories, status } = useQuery({
  key: qk.manageCategories(),
  query: () =>
    withFallback(
      requestFetch<Category[]>("/api/categories?scope=manage&forSelector=true"),
      [] as Category[],
    ),
});
const pending = computed(() => status.value === "pending");
const refreshCategories = () => queryCache.invalidateQueries({ key: ["categories"] });

/** 直接改分类树缓存（乐观更新 / 回滚用） */
function setCategoriesCache(mutator: (list: Category[]) => Category[]) {
  queryCache.setQueryData<Category[]>(qk.manageCategories(), (old) => mutator(old ?? []));
}

/** 递归移除指定 id 的分类（含其子树） */
function removeCategoryById(list: Category[], id: string): Category[] {
  return list
    .filter((c) => c.id !== id)
    .map((c) => (c.children?.length ? { ...c, children: removeCategoryById(c.children, id) } : c));
}

/** 递归就地更新指定 id 的分类字段 */
function updateCategoryById(list: Category[], id: string, patch: Partial<Category>): Category[] {
  return list.map((c) => {
    if (c.id === id) return { ...c, ...patch };
    if (c.children?.length) return { ...c, children: updateCategoryById(c.children, id, patch) };
    return c;
  });
}

/** 把分类挂到指定父（parentId 为 null 挂顶层） */
function attachCategory(list: Category[], cat: Category, parentId: string | null): Category[] {
  if (!parentId) return [cat, ...list];
  return list.map((c) =>
    c.id === parentId
      ? { ...c, children: [...(c.children ?? []), cat] }
      : c.children?.length
        ? { ...c, children: attachCategory(c.children, cat, parentId) }
        : c,
  );
}

const topCategories = computed(() => (categories.value ?? []).filter((category) => !category.parentId));
const childCount = computed(() =>
  topCategories.value.reduce((sum, category) => sum + (category.children?.length ?? 0), 0),
);

const search = ref("");
const visibility = ref("all");

const visibilityItems = [
  { label: "全部可见性", value: "all" },
  { label: "公开", value: "public" },
  { label: "私有", value: "private" },
  { label: "已隐藏", value: "hidden" },
];

function matches(category: Category): boolean {
  const keyword = search.value.trim().toLowerCase();
  if (keyword && !category.name.toLowerCase().includes(keyword)) return false;
  if (visibility.value === "public" && !category.isPublic) return false;
  if (visibility.value === "private" && (category.isPublic || category.isHidden)) return false;
  if (visibility.value === "hidden" && !category.isHidden) return false;
  return true;
}

const rows = computed<RowCategory[]>(() => {
  const result: RowCategory[] = [];
  for (const category of topCategories.value) {
    const children = category.children ?? [];
    const parentMatch = matches(category);
    const visibleChildren = parentMatch
      ? children
      : children.filter((child) => matches(child));

    if (!parentMatch && visibleChildren.length === 0) continue;

    result.push({
      ...category,
      depth: 0,
      linkCount: category.links?.length ?? 0,
      childCount: children.length,
      ownerName: category.user?.name || category.user?.username || "—",
    });

    for (const child of visibleChildren) {
      result.push({
        ...child,
        depth: 1,
        linkCount: child.links?.length ?? 0,
        childCount: 0,
        // 子分类有自己的创建者，不能沿用父分类的
        ownerName: child.user?.name || child.user?.username || "—",
      });
    }
  }
  return result;
});

function canManage(category: RowCategory): boolean {
  if (category.isHidden && !isAdmin.value) return false;
  if (isAdmin.value) return category.isPublic || category.userId === currentUserId.value;
  return category.userId === currentUserId.value;
}

const formOpen = ref(false);
const submitting = ref(false);
const editing = ref<RowCategory | null>(null);
const form = reactive({
  name: "",
  icon: "Folder",
  parentId: "root",
  isPublic: false,
  isHidden: false,
});

const parentItems = computed(() => {
  const options = topCategories.value
    .filter((category) => category.id !== editing.value?.id)
    .map((category) => ({
      label: category.name,
      value: category.id,
      icon: categoryIconName(category.icon),
    }));
  return [{ label: "无（顶级分类）", value: "root", icon: "i-lucide-minus" }, ...options];
});

const parentLocked = computed(() => {
  const target = editing.value;
  if (!target) return false;
  if (target.depth === 1) return false;
  return (target.childCount ?? 0) > 0;
});

/** 收起状态显示当前上级分类的图标 */
const parentSelectedIcon = computed(
  () => parentItems.value.find((item) => item.value === form.parentId)?.icon,
);

function openCreate(parentId?: string) {
  editing.value = null;
  form.name = "";
  form.icon = "Folder";
  form.parentId = parentId ?? "root";
  form.isPublic = false;
  form.isHidden = false;
  formOpen.value = true;
}

function openEdit(category: RowCategory) {
  editing.value = category;
  form.name = category.name;
  form.icon = category.icon || "Folder";
  form.parentId = category.parentId ?? "root";
  form.isPublic = category.isPublic;
  form.isHidden = category.isHidden;
  formOpen.value = true;
}

function errorMessage(error: unknown, fallback: string): string {
  return (error as { data?: { error?: string } })?.data?.error || fallback;
}

async function handleSubmit() {
  if (!form.name.trim()) {
    toast.error("请输入分类名称");
    return;
  }

  submitting.value = true;
  const snapshot = categories.value ?? [];
  const body = {
    name: form.name,
    icon: form.icon || null,
    parentId: form.parentId === "root" ? null : form.parentId,
    isPublic: form.isPublic,
    ...(isAdmin.value && editing.value ? { isHidden: form.isHidden } : {}),
  };
  const targetParentId = body.parentId;

  try {
    if (editing.value) {
      const id = editing.value.id;
      const prevParentId = editing.value.parentId ?? null;
      // 乐观：就地更新字段；若父分类变了，先摘除再挂到新父
      setCategoriesCache((list) => {
        if (prevParentId === targetParentId) return updateCategoryById(list, id, body as Partial<Category>);
        const detached = removeCategoryById(list, id);
        const moved: Category = { ...editing.value!, ...(body as Partial<Category>), children: editing.value!.children ?? [] };
        return attachCategory(detached, moved, targetParentId);
      });
      formOpen.value = false;
      await $fetch(`/api/categories/${id}`, { method: "PUT", body });
      toast.success("分类已更新");
      notify("Category");
    } else {
      const tempId = `optimistic-${Date.now()}`;
      const tempCat: Category = {
        id: tempId,
        slug: null,
        name: body.name,
        icon: body.icon,
        parentId: targetParentId,
        isPublic: body.isPublic,
        isHidden: false,
        userId: currentUserId.value,
        sortOrder: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        children: [],
      } as Category;
      setCategoriesCache((list) => attachCategory(list, tempCat, targetParentId));
      formOpen.value = false;
      const created = await $fetch<Category>("/api/categories", { method: "POST", body });
      // 用真实数据替换临时节点
      setCategoriesCache((list) => updateCategoryById(list, tempId, { ...created, children: created.children ?? [] }));
      toast.success("分类已创建");
      notify("Category");
    }
  } catch (error) {
    // 失败回滚整棵树
    queryCache.setQueryData<Category[]>(qk.manageCategories(), snapshot);
    toast.error(errorMessage(error, "保存失败"));
  } finally {
    submitting.value = false;
  }
}

const deleteTarget = ref<RowCategory | null>(null);
const deleteOpen = computed({
  get: () => !!deleteTarget.value,
  set: (value: boolean) => {
    if (!value) deleteTarget.value = null;
  },
});
/** 删除影响范围：名称 + 链接数 + 子分类数，逐条列出，避免用户对级联删除无感知 */
const deleteImpact = computed(() => {
  const target = deleteTarget.value;
  if (!target) return [];
  const items = [`将删除分类「${target.name}」`];
  if (target.linkCount > 0) items.push(`该分类下的 ${target.linkCount} 个链接会一并删除`);
  if (target.childCount > 0) items.push(`包含 ${target.childCount} 个子分类，会一并删除`);
  return items;
});
const deleting = ref(false);

function requestDelete(category: RowCategory) {
  deleteTarget.value = category;
}

async function confirmDelete() {
  const category = deleteTarget.value;
  if (!category) return;
  deleting.value = true;
  const snapshot = categories.value ?? [];
  // 乐观：先从树里移除（含子分类）
  setCategoriesCache((list) => removeCategoryById(list, category.id));
  deleteTarget.value = null;
  try {
    await $fetch(`/api/categories/${category.id}`, { method: "DELETE" });
    toast.success("分类已删除");
    notify("Category");
  } catch (error) {
    queryCache.setQueryData<Category[]>(qk.manageCategories(), snapshot);
    toast.error(errorMessage(error, "删除失败"));
  } finally {
    deleting.value = false;
  }
}

/** 操作列菜单：添加子分类 / 编辑 / 删除（无权限时返回空） */
function rowMenu(row: RowCategory): DropdownMenuItem[][] {
  if (!canManage(row)) return [];

  const items: DropdownMenuItem[][] = [];

  if (row.depth === 0) {
    items.push([
      { label: "添加子分类", icon: "i-lucide-plus", onSelect: () => openCreate(row.id) },
    ]);
  }

  items.push([
    { label: "编辑", icon: "i-lucide-square-pen", onSelect: () => openEdit(row) },
    {
      label: "删除",
      icon: "i-lucide-trash-2",
      color: "error",
      onSelect: () => requestDelete(row),
    },
  ]);

  return items;
}
</script>
