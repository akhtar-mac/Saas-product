/**
 * Last-login visibility policy:
 *  - Super Admin (1) & Admin (2): can view last_login_at for all users.
 *  - HR (14): can view last_login_at for employees (all non-admin roles).
 *  - Department Managers: can view last_login_at only for their own team's employees:
 *      - Operations Manager (3) -> Operations Employee (8), Operations Assistant (12)
 *      - Sales Manager (4)      -> Sales Employee (7), Sales Assistant (13)
 *      - Marketing Manager (5)  -> Marketing Employee (9)
 *      - Franchise Manager (6)  -> Franchise Partner / Exec (10)
 *  - All other roles: cannot view anyone's last_login_at (redacted to null).
 */
export interface LastLoginActor {
  roleIds?: number[];
  roleName?: string | null;
  roles?: string[];
  permissions?: string[];
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
}

export const MANAGER_TEAM_ROLES: Readonly<Record<number, readonly number[]>> = {
  3: [8, 12],
  4: [7, 13],
  5: [9],
  6: [10],
};

const ROLE_KEY_TO_ID: Readonly<Record<string, number>> = {
  super_admin: 1,
  admin: 2,
  operations_manager: 3,
  sales_manager: 4,
  marketing_manager: 5,
  franchise_manager: 6,
  sales_employee: 7,
  operations_employee: 8,
  marketing_employee: 9,
  franchise_partner: 10,
  franchise_employee: 10,
  consultation: 11,
  operations_assistant: 12,
  sales_assistant: 13,
  hr: 14,
  website_manager: 15,
  staff: 16,
};

function normalizeRoleIds(actor: LastLoginActor | null | undefined): number[] {
  if (!actor) return [];
  const ids = new Set<number>();
  for (const id of actor.roleIds || []) {
    if (Number.isFinite(Number(id)) && Number(id) > 0) ids.add(Number(id));
  }
  const names = [actor.roleName, ...(actor.roles || [])].filter(Boolean) as string[];
  for (const raw of names) {
    const key = raw.toLowerCase().trim();
    if (ROLE_KEY_TO_ID[key]) ids.add(ROLE_KEY_TO_ID[key]);
  }
  return [...ids];
}

export function isAdminActor(actor: LastLoginActor | null | undefined): boolean {
  if (!actor) return false;
  if (actor.isSuperAdmin || actor.isAdmin) return true;
  const ids = normalizeRoleIds(actor);
  return ids.includes(1) || ids.includes(2);
}

export function isHrActor(actor: LastLoginActor | null | undefined): boolean {
  if (!actor) return false;
  const ids = normalizeRoleIds(actor);
  if (ids.includes(14)) return true;
  const perms = actor.permissions || [];
  return perms.some((p) => p.startsWith('hr:'));
}

export function canSeeAnyLastLogin(actor: LastLoginActor | null | undefined): boolean {
  if (!actor) return false;
  if (isAdminActor(actor) || isHrActor(actor)) return true;
  return normalizeRoleIds(actor).some((id) => id in MANAGER_TEAM_ROLES);
}

export function canViewLastLogin(
  actor: LastLoginActor | null | undefined,
  targetRoleId: number | null | undefined
): boolean {
  if (!actor) return false;
  if (isAdminActor(actor)) return true;
  const target = Number(targetRoleId);
  if (!Number.isFinite(target) || target <= 0) return false;
  if (isHrActor(actor) && target !== 1 && target !== 2) return true;
  const ids = normalizeRoleIds(actor);
  return ids.some((id) => {
    const allowed = MANAGER_TEAM_ROLES[id];
    return Array.isArray(allowed) && allowed.includes(target);
  });
}

export function redactLastLogin(
  actor: LastLoginActor | null | undefined,
  targetRoleId: number | null | undefined,
  value: Date | string | null | undefined
): string | null {
  if (!value || !canViewLastLogin(actor, targetRoleId)) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

export function actorFromRequest(req: any): LastLoginActor | null {
  if (req?.rbac?.profile) {
    const p = req.rbac.profile;
    return {
      roleIds: p.roleIds,
      roleName: p.roleKey,
      permissions: p.effective,
      isAdmin: p.isAdmin,
      isSuperAdmin: p.isSuperAdmin,
    };
  }
  const u = req?.user;
  if (!u) return null;
  const roleIds = Array.isArray(u.role_ids)
    ? u.role_ids.map(Number)
    : u.role_id
      ? [Number(u.role_id)]
      : [];
  return {
    roleIds,
    roleName: u.role_name,
    roles: Array.isArray(u.roles) ? u.roles : [],
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
  };
}
