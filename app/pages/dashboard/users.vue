<template>
  <div class="flex h-[calc(100dvh-2.5rem)] flex-col gap-4 overflow-hidden">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-foreground font-display">用户管理</h1>
        <p class="mt-1 text-sm text-muted-foreground">共 {{ filteredRows.length }} 个用户<span v-if="search || roleFilter !== 'all'"> · 全部 {{ userRows.length }} 个</span></p>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          variant="soft"
          color="neutral"
          icon="i-lucide-refresh-cw"
          :loading="pending"
          aria-label="刷新"
          @click="refreshUsers()"
        />
        <UButton icon="i-lucide-user-plus" @click="openCreate">新建用户</UButton>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <UInput
        v-model="search"
        icon="i-lucide-search"
        placeholder="搜索用户名、邮箱或显示名称"
        class="w-full sm:w-72"
      />
      <USelect v-model="roleFilter" :items="roleFilterItems" class="w-36" />
      <UButton
        v-if="search || roleFilter !== 'all'"
        variant="ghost"
        color="neutral"
        size="sm"
        icon="i-lucide-x"
        @click="search = ''; roleFilter = 'all'"
      >
        清除筛选
      </UButton>
    </div>

    <div class="min-h-0 flex-1">
    <DataTable
      v-model:selected="selectedIds"
      :columns="columns"
      :data="filteredRows"
      row-key="id"
      selectable
      sticky-header
      :loading="pending"
      :loading-rows="6"
      :min-width="720"
      body-height="fill"
      class="h-full"
      empty-text="还没有用户"
      @update:selected="onSelectionChange"
    >
      <template #cell-user="{ row }">
        <div class="flex min-w-0 items-center gap-3">
          <UAvatar
            :src="row.image ? proxyImageUrl(row.image, 96) : undefined"
            :alt="row.name || row.username || 'U'"
            size="sm"
            class="shrink-0"
          />
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-sm font-medium text-foreground">{{ row.name || row.username || "未命名" }}</span>
              <StatusBadge v-if="row.id === currentUserId" color="primary">我</StatusBadge>
            </div>
            <p class="truncate text-xs text-muted-foreground">
              {{ row.email || "—" }}
            </p>
          </div>
        </div>
      </template>

      <template #cell-role="{ row }">
        <div class="flex flex-wrap items-center gap-1">
          <StatusBadge :color="row.role === 'admin' ? 'primary' : 'neutral'">
            {{ row.role === "admin" ? "管理员" : "普通用户" }}
          </StatusBadge>
          <StatusBadge v-if="row.isSystemAdmin" color="warning">系统</StatusBadge>
        </div>
      </template>

      <template #cell-linkCount="{ row }">
        <span class="text-sm tabular-nums text-muted-foreground">{{ row._count?.links ?? 0 }}</span>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="text-xs tabular-nums text-foreground">{{ formatDateTime(row.createdAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <UDropdownMenu :items="rowMenu(row)" :content="{ align: 'end' }">
          <UButton
            variant="ghost"
            color="neutral"
            size="xs"
            square
            icon="i-lucide-ellipsis"
            aria-label="用户操作"
          />
        </UDropdownMenu>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-users"
          :title="search || roleFilter !== 'all' ? '没有符合条件的用户' : '还没有用户'"
          :description="search || roleFilter !== 'all' ? '调整筛选条件后重试' : ''"
        />
      </template>
    </DataTable>
    </div>

    <!-- 批量操作条：选中后固定在底部 -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-3 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-3 opacity-0"
    >
      <div
        v-if="selectedIds.length > 0"
        class="sticky bottom-4 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur"
      >
        <span class="text-sm font-medium text-foreground">
          已选 <span class="tabular-nums text-primary">{{ selectedIds.length }}</span> 项
        </span>
        <div class="ml-auto flex flex-wrap items-center gap-2">
          <UButton size="xs" variant="soft" color="neutral" icon="i-lucide-shield" @click="requestBatchRole('admin')">
            设为管理员
          </UButton>
          <UButton size="xs" variant="soft" color="neutral" icon="i-lucide-user-round" @click="requestBatchRole('user')">
            设为普通用户
          </UButton>
          <UButton size="xs" variant="soft" color="error" icon="i-lucide-trash-2" @click="requestBatchDelete">
            删除
          </UButton>
          <UButton size="xs" variant="ghost" color="neutral" icon="i-lucide-x" @click="clearSelection">
            取消选择
          </UButton>
        </div>
      </div>
    </Transition>

    <MorphModal v-model:open="createOpen" title="新建用户" :ui="{ content: 'max-w-lg' }">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleCreate">
          <UFormField label="用户名" required>
            <UInput v-model="createForm.username" placeholder="仅字母、数字和连字符" class="w-full" />
          </UFormField>
          <UFormField label="显示名称">
            <UInput v-model="createForm.name" placeholder="可选，默认与用户名相同" class="w-full" />
          </UFormField>
          <UFormField label="邮箱" required>
            <UInput v-model="createForm.email" type="email" placeholder="name@example.com" class="w-full" />
          </UFormField>
          <UFormField label="密码" required>
            <div class="flex gap-2">
              <UInput v-model="createForm.password" placeholder="至少 6 位" class="flex-1" />
              <UButton variant="soft" color="neutral" icon="i-lucide-dices" @click="createForm.password = randomPassword()">
                生成
              </UButton>
            </div>
          </UFormField>
          <UFormField label="角色">
            <USelect v-model="createForm.role" :items="roleItems" class="w-full" />
          </UFormField>
          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" color="neutral" @click="createOpen = false">取消</UButton>
            <UButton type="submit" :loading="submitting">创建用户</UButton>
          </div>
        </form>
      </template>
    </MorphModal>

    <MorphModal v-model:open="resetOpen" title="重置密码" :ui="{ content: 'max-w-md' }">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleReset">
          <p class="text-sm text-muted-foreground">
            为目标用户「{{ resetTarget?.name || resetTarget?.username }}」设置新密码，原密码立即失效。
          </p>
          <UFormField label="新密码" required>
            <div class="flex gap-2">
              <UInput v-model="newPassword" placeholder="至少 6 位" class="flex-1" />
              <UButton variant="soft" color="neutral" icon="i-lucide-dices" @click="newPassword = randomPassword()">
                生成
              </UButton>
            </div>
          </UFormField>
          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" color="neutral" @click="resetOpen = false">取消</UButton>
            <UButton type="submit" :loading="submitting">重置密码</UButton>
          </div>
        </form>
      </template>
    </MorphModal>

    <ConfirmDialog
      :open="deleteOpen"
      title="删除用户"
      confirm-label="确认删除"
      :loading="submitting"
      :impact="deleteImpact"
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
      :danger="batchConfirmMeta?.danger ?? false"
      @update:open="(v) => { if (!v) batchConfirmOpen = false }"
      @confirm="confirmBatchAction"
    />
  </div>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { SessionUser } from "~~/shared/types";
import type { DataTableColumn } from "~/components/ui/data-table/types";
import DataTable from "~/components/ui/data-table/DataTable.vue";

definePageMeta({ middleware: ["auth", "admin"], layout: "dashboard" });

interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  username: string | null;
  image: string | null;
  role: string;
  isSystemAdmin: boolean;
  createdAt: string;
  _count?: { links: number };
}

/** 表格列定义：虚拟列（user/role/linkCount/createdAt/actions）通过 #cell-<id> 插槽渲染 */
const columns: DataTableColumn<UserRow>[] = [
  { id: "user", key: "name", header: "用户", width: "full" },
  { id: "role", key: "role", header: "角色", width: "auto", sortable: true },
  { id: "linkCount", header: "链接数", width: "auto", align: "end" },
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

const { data: users, status } = useQuery({
  key: qk.users(),
  query: () => withFallback(requestFetch<UserRow[]>("/api/users"), [] as UserRow[]),
});
const pending = computed(() => status.value === "pending");
const refreshUsers = () => queryCache.invalidateQueries({ key: ["users"] });

/** 直接改用户列表缓存（乐观更新 / 回滚用） */
function setUsersCache(mutator: (list: UserRow[]) => UserRow[]) {
  queryCache.setQueryData<UserRow[]>(qk.users(), (old) => mutator(old ?? []));
}

const userRows = computed(() => users.value ?? []);
const submitting = ref(false);

const search = ref("");
const roleFilter = ref("all");

const roleFilterItems = [
  { label: "全部角色", value: "all" },
  { label: "管理员", value: "admin" },
  { label: "普通用户", value: "user" },
];

/** 用户列表过滤：关键词命中用户名/邮箱/显示名，角色下拉单独过滤 */
const filteredRows = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  return userRows.value.filter((row) => {
    if (roleFilter.value !== "all" && row.role !== roleFilter.value) return false;
    if (!keyword) return true;
    const haystack = `${row.name ?? ""} ${row.username ?? ""} ${row.email ?? ""}`.toLowerCase();
    return haystack.includes(keyword);
  });
});

const roleItems = [
  { label: "普通用户", value: "user" },
  { label: "管理员", value: "admin" },
];

/** 创建时间：统一按北京时间（Asia/Shanghai）显示到分钟，不随查看者浏览器时区漂移 */
function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

function errorMessage(error: unknown, fallback: string): string {
  return (error as { data?: { error?: string } })?.data?.error || fallback;
}

function randomPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => chars[value % chars.length]).join("");
}

const createOpen = ref(false);
const createForm = reactive({
  username: "",
  name: "",
  email: "",
  password: "",
  role: "user",
});

function openCreate() {
  createForm.username = "";
  createForm.name = "";
  createForm.email = "";
  createForm.password = randomPassword();
  createForm.role = "user";
  createOpen.value = true;
}

async function handleCreate() {
  submitting.value = true;
  const tempId = `optimistic-${Date.now()}`;
  const tempRow: UserRow & { [k: string]: unknown } = {
    id: tempId,
    name: createForm.name.trim() || createForm.username.trim(),
    email: createForm.email.trim(),
    username: createForm.username.trim(),
    image: null,
    role: createForm.role,
    isSystemAdmin: false,
    createdAt: new Date().toISOString(),
    _count: { links: 0 },
  };
  // 乐观：先插入临时行
  setUsersCache((list) => [tempRow as UserRow, ...list]);
  createOpen.value = false;
  try {
    const created = await $fetch<UserRow>("/api/users", {
      method: "POST",
      body: {
        username: createForm.username.trim(),
        name: createForm.name.trim(),
        email: createForm.email.trim(),
        password: createForm.password,
        role: createForm.role,
      },
    });
    // 用真实行替换临时行
    setUsersCache((list) => list.map((u) => (u.id === tempId ? { ...created } : u)));
    toast.success("用户已创建");
    notify("User");
  } catch (error) {
    // 失败移除临时行
    setUsersCache((list) => list.filter((u) => u.id !== tempId));
    toast.error(errorMessage(error, "创建失败"));
  } finally {
    submitting.value = false;
  }
}

async function changeRole(row: UserRow, role: "admin" | "user") {
  const prevRole = row.role;
  setUsersCache((list) => list.map((u) => (u.id === row.id ? { ...u, role } : u)));
  try {
    await $fetch(`/api/users/${row.id}`, { method: "PATCH", body: { role } });
    toast.success(role === "admin" ? "已设为管理员" : "已设为普通用户");
    notify("User");
  } catch (error) {
    setUsersCache((list) => list.map((u) => (u.id === row.id ? { ...u, role: prevRole } : u)));
    toast.error(errorMessage(error, "操作失败"));
  }
}

const resetOpen = ref(false);
const resetTarget = ref<UserRow | null>(null);
const newPassword = ref("");

function openReset(row: UserRow) {
  resetTarget.value = row;
  newPassword.value = randomPassword();
  resetOpen.value = true;
}

async function handleReset() {
  const target = resetTarget.value;
  if (!target) return;
  submitting.value = true;
  try {
    await $fetch(`/api/users/${target.id}`, { method: "PATCH", body: { password: newPassword.value } });
    toast.success(`已重置 ${target.name || target.username} 的密码`);
    resetOpen.value = false;
    notify("User");
  } catch (error) {
    toast.error(errorMessage(error, "重置失败"));
  } finally {
    submitting.value = false;
  }
}

const deleteTarget = ref<UserRow | null>(null);
const deleteOpen = computed({
  get: () => !!deleteTarget.value,
  set: (value: boolean) => {
    if (!value) deleteTarget.value = null;
  },
});
/** 删除影响范围：用户身份 + 归属数据量，逐条列出 */
const deleteImpact = computed(() => {
  const target = deleteTarget.value;
  if (!target) return [];
  const label = target.name || target.username || target.email || target.id;
  const items = [`将删除用户「${label}」`];
  const linkCount = target._count?.links ?? 0;
  if (linkCount > 0) items.push(`该用户的 ${linkCount} 个链接会一并删除`);
  items.push("该用户创建的分类会一并删除");
  if (target.isSystemAdmin) items.push("该账号是系统管理员");
  return items;
});

function requestDelete(row: UserRow) {
  deleteTarget.value = row;
}

async function confirmDelete() {
  const target = deleteTarget.value;
  if (!target) return;
  submitting.value = true;
  const snapshot = users.value ?? [];
  // 乐观：先移除
  setUsersCache((list) => list.filter((u) => u.id !== target.id));
  deleteTarget.value = null;
  try {
    await $fetch(`/api/users/${target.id}`, { method: "DELETE" });
    toast.success("用户已删除");
    notify("User");
  } catch (error) {
    // 失败恢复
    queryCache.setQueryData<UserRow[]>(qk.users(), snapshot);
    toast.error(errorMessage(error, "删除失败"));
  } finally {
    submitting.value = false;
  }
}

function rowMenu(row: UserRow): DropdownMenuItem[][] {
  const items: DropdownMenuItem[][] = [];

  if (row.role === "admin") {
    items.push([
      {
        label: "设为普通用户",
        icon: "i-lucide-user-round",
        disabled: row.isSystemAdmin,
        onSelect: () => changeRole(row, "user"),
      },
    ]);
  } else {
    items.push([
      {
        label: "设为管理员",
        icon: "i-lucide-shield",
        onSelect: () => changeRole(row, "admin"),
      },
    ]);
  }

  items.push([
    { label: "重置密码", icon: "i-lucide-key-round", onSelect: () => openReset(row) },
  ]);

  if (!row.isSystemAdmin && row.id !== currentUserId.value) {
    items.push([
      {
        label: "删除用户",
        icon: "i-lucide-trash-2",
        color: "error",
        onSelect: () => requestDelete(row),
      },
    ]);
  }

  return items;
}

/* ------------------------------ 批量操作 ------------------------------ */

const selectedIds = ref<string[]>([]);

function onSelectionChange(ids: string[]) {
  selectedIds.value = ids;
}

function clearSelection() {
  selectedIds.value = [];
}

/** 当前选中且允许操作的行（排除系统管理员与自己） */
const actionableSelected = computed(() =>
  userRows.value.filter(
    (row) => selectedIds.value.includes(row.id) && !row.isSystemAdmin && row.id !== currentUserId.value,
  ),
);

const batchApplying = ref(false);

/* ---------------------- 批量操作确认（全部先弹确认框） ---------------------- */

type BatchKind = "to-admin" | "to-user" | "delete";

const batchConfirm = ref<{ kind: BatchKind | null; loading: boolean }>({ kind: null, loading: false });

const batchConfirmMeta = computed(() => {
  const kind = batchConfirm.value.kind;
  const count = actionableSelected.value.length;
  if (!kind) return null;

  if (kind === "delete") {
    const linkTotal = actionableSelected.value.reduce((sum, row) => sum + (row._count?.links ?? 0), 0);
    const impact = [`将删除 ${count} 个用户`];
    if (linkTotal > 0) impact.push(`这些用户的 ${linkTotal} 个链接会一并删除`);
    impact.push("这些用户创建的分类会一并删除");
    return { title: "批量删除用户", label: "确认删除", impact, irreversible: true, danger: true };
  }

  const toAdmin = kind === "to-admin";
  return {
    title: toAdmin ? "批量设为管理员" : "批量设为普通用户",
    label: toAdmin ? "设为管理员" : "设为普通用户",
    impact: [
      `将把选中的 ${count} 个用户${toAdmin ? "设为管理员" : "设为普通用户"}`,
      toAdmin ? "管理员可以管理所有用户与内容" : "普通用户只能管理自己创建的内容",
    ],
    irreversible: false,
    danger: false,
  };
});

const batchConfirmOpen = computed({
  get: () => batchConfirm.value.kind !== null,
  set: (open: boolean) => {
    if (!open) batchConfirm.value = { kind: null, loading: false };
  },
});

function requestBatchRole(role: "admin" | "user") {
  if (actionableSelected.value.length === 0) {
    toast.warning("选中的用户都不可修改");
    return;
  }
  batchConfirm.value = { kind: role === "admin" ? "to-admin" : "to-user", loading: false };
}

function requestBatchDelete() {
  if (actionableSelected.value.length === 0) {
    toast.warning("选中的用户都不可删除");
    return;
  }
  batchConfirm.value = { kind: "delete", loading: false };
}

async function confirmBatchAction() {
  const kind = batchConfirm.value.kind;
  if (!kind) return;
  batchConfirm.value.loading = true;
  try {
    if (kind === "delete") await runBatchDelete();
    else await runBatchSetRole(kind === "to-admin" ? "admin" : "user");
  } finally {
    batchConfirm.value = { kind: null, loading: false };
  }
}

async function runBatchSetRole(role: "admin" | "user") {
  const targets = actionableSelected.value;
  if (targets.length === 0) return;

  batchApplying.value = true;
  const failures: string[] = [];
  try {
    for (const row of targets) {
      if (row.role === role) continue;
      try {
        await $fetch(`/api/users/${row.id}`, { method: "PATCH", body: { role } });
      } catch {
        failures.push(row.name || row.username || row.id);
      }
    }
    const done = targets.length - failures.length;
    if (done > 0) {
      toast.success(`已${role === "admin" ? "设为管理员" : "设为普通用户"} ${done} 个用户`);
      await refreshUsers();
      notify("User");
    }
    if (failures.length > 0) {
      toast.error(`${failures.length} 个用户操作失败：${failures.slice(0, 3).join("、")}`);
    }
    clearSelection();
  } finally {
    batchApplying.value = false;
  }
}

async function runBatchDelete() {
  const targets = actionableSelected.value;
  if (targets.length === 0) return;

  batchApplying.value = true;
  const failures: string[] = [];
  try {
    for (const row of targets) {
      try {
        await $fetch(`/api/users/${row.id}`, { method: "DELETE" });
      } catch {
        failures.push(row.name || row.username || row.id);
      }
    }
    const done = targets.length - failures.length;
    if (done > 0) {
      toast.success(`已删除 ${done} 个用户`);
      await refreshUsers();
      notify("User");
    }
    if (failures.length > 0) {
      toast.error(`${failures.length} 个用户删除失败：${failures.slice(0, 3).join("、")}`);
    }
    clearSelection();
  } finally {
    batchApplying.value = false;
  }
}
</script>
