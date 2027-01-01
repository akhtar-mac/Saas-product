/**
 * Resolve the display name for `task_assign.assign_to`.
 *
 * The assignment dropdown (`GET /v1/crm/operation-staff`) reads `users`, so
 * `assign_to` stores `users.id`. `staff_users.id` is a separate sequence: the
 * same number can belong to a different person. Prefer the users-table name.
 */

export const TASK_ASSIGNEE_NAME_SQL = `COALESCE(u.username, su.name, CONCAT('User #', ta.assign_to))`;

export const TASK_ASSIGNEE_SEARCH_SQL = `COALESCE(u.username, su.name)`;

export function resolveTaskAssigneeName(input: {
  usersUsername?: string | null;
  staffUsersName?: string | null;
  assignTo?: number | string | null;
}): string | null {
  const usersName = trimName(input.usersUsername);
  if (usersName) return usersName;

  const staffName = trimName(input.staffUsersName);
  if (staffName) return staffName;

  if (input.assignTo === null || input.assignTo === undefined || input.assignTo === '') {
    return null;
  }
  return `User #${input.assignTo}`;
}

function trimName(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
