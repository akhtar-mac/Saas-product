import { describe, expect, it } from 'vitest';
import {
  TASK_ASSIGNEE_NAME_SQL,
  TASK_ASSIGNEE_SEARCH_SQL,
  resolveTaskAssigneeName,
} from './task-assignee-name.js';

describe('task assignee name resolution', () => {
  it('prefers the users-table person when the same numeric id exists in staff_users', () => {
    expect(
      resolveTaskAssigneeName({
        usersUsername: 'Harshada Pendhare',
        staffUsersName: 'Rutuja Gavande',
        assignTo: 113,
      })
    ).toBe('Harshada Pendhare');

    expect(
      resolveTaskAssigneeName({
        usersUsername: 'Parth Adhude',
        staffUsersName: 'Vardhaman Gandhi',
        assignTo: 149,
      })
    ).toBe('Parth Adhude');

    expect(
      resolveTaskAssigneeName({
        usersUsername: 'Akshay Rayamul',
        staffUsersName: 'Pritam Ambure',
        assignTo: 176,
      })
    ).toBe('Akshay Rayamul');
  });

  it('falls back to staff_users only when users has no name for that id', () => {
    expect(
      resolveTaskAssigneeName({
        usersUsername: null,
        staffUsersName: 'Legacy Staff Only',
        assignTo: 901,
      })
    ).toBe('Legacy Staff Only');
  });

  it('falls back to User #id when neither table has a name', () => {
    expect(
      resolveTaskAssigneeName({
        usersUsername: null,
        staffUsersName: null,
        assignTo: 113,
      })
    ).toBe('User #113');
  });

  it('keeps SQL COALESCE order aligned with the users-first rule', () => {
    expect(TASK_ASSIGNEE_NAME_SQL).toBe(
      `COALESCE(u.username, su.name, CONCAT('User #', ta.assign_to))`
    );
    expect(TASK_ASSIGNEE_SEARCH_SQL).toBe(`COALESCE(u.username, su.name)`);
    expect(TASK_ASSIGNEE_NAME_SQL.indexOf('u.username')).toBeLessThan(
      TASK_ASSIGNEE_NAME_SQL.indexOf('su.name')
    );
  });
});
