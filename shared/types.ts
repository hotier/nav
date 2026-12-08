/** 前后端共享的数据类型（Nitro 与 Vue 均可导入） */

export interface Category {
  id: string;
  slug: string | null;
  name: string;
  icon: string | null;
  parentId: string | null;
  isPublic: boolean;
  isHidden: boolean;
  userId: string | null;
  sortOrder: number;
  createdAt: string | Date;
  updatedAt: string | Date;
  _count?: { links: number };
  children?: Category[];
  links?: Link[];
  user?: { id: string; name: string | null; username: string | null; image: string | null };
}

export interface Link {
  id: string;
  title: string;
  url: string;
  altUrl: string | null;
  description: string | null;
  favicon: string | null;
  categoryId: string;
  userId: string;
  isPrivate: boolean;
  isHidden: boolean;
  isPinned: boolean;
  sortOrder: number;
  status: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  category?: Pick<Category, "id" | "name" | "icon">;
  user?: { id: string; name: string | null; username: string | null; image: string | null };
}

/** 操作审计日志（后台排查用，只读） */
export interface AuditLog {
  id: string;
  operatorId: string | null;
  operatorName: string | null;
  /** 操作类型：login / logout / link.create / link.update / link.delete / ... */
  action: string;
  /** 实体类型：Link / Category / User / Account / Auth */
  entityType: string;
  entityId: string | null;
  entityLabel: string | null;
  /** 关键参数 / 前后快照（JSON 字符串） */
  details: string | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: string | Date;
}

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string | null;
}

export interface LinkFormData {
  title: string;
  url: string;
  altUrl?: string;
  description?: string;
  favicon?: string;
  categoryId: string;
  isPrivate: boolean;
  isPinned?: boolean;
}
