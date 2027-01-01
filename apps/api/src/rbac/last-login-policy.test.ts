import { describe, it, expect } from 'vitest';
import { canSeeAnyLastLogin, canViewLastLogin, redactLastLogin } from './last-login-policy.js';

const TS = new Date('2026-12-14T11:30:00.000Z');

describe('last-login visibility policy', () => {
  it('allows Admin and Super Admin to see every role last login', () => {
    for (const actor of [
      { roleIds: [1], isSuperAdmin: true },
      { roleIds: [2], isAdmin: true },
    ]) {
      for (const targetRole of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 16]) {
        expect(canViewLastLogin(actor, targetRole)).toBe(true);
        expect(redactLastLogin(actor, targetRole, TS)).toBe(TS.toISOString());
      }
    }
  });

  it('allows HR to see employees and managers, but hides Super Admin and Admin', () => {
    const hr = { roleIds: [14], permissions: ['hr:view', 'hr:employees_manage'] };
    expect(canSeeAnyLastLogin(hr)).toBe(true);
    expect(canViewLastLogin(hr, 1)).toBe(false);
    expect(canViewLastLogin(hr, 2)).toBe(false);
    for (const targetRole of [3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14]) {
      expect(canViewLastLogin(hr, targetRole)).toBe(true);
    }
  });

  it('restricts each Manager to their own department employees only', () => {
    const salesMgr = { roleIds: [4] };
    expect(canViewLastLogin(salesMgr, 7)).toBe(true);
    expect(canViewLastLogin(salesMgr, 13)).toBe(true);
    expect(canViewLastLogin(salesMgr, 8)).toBe(false);
    expect(canViewLastLogin(salesMgr, 10)).toBe(false);
    expect(canViewLastLogin(salesMgr, 1)).toBe(false);
    expect(canViewLastLogin(salesMgr, 4)).toBe(false);

    const opsMgr = { roleIds: [3] };
    expect(canViewLastLogin(opsMgr, 8)).toBe(true);
    expect(canViewLastLogin(opsMgr, 12)).toBe(true);
    expect(canViewLastLogin(opsMgr, 7)).toBe(false);

    const mktMgr = { roleIds: [5] };
    expect(canViewLastLogin(mktMgr, 9)).toBe(true);
    expect(canViewLastLogin(mktMgr, 7)).toBe(false);

    const frMgr = { roleIds: [6] };
    expect(canViewLastLogin(frMgr, 10)).toBe(true);
    expect(canViewLastLogin(frMgr, 7)).toBe(false);
  });

  it('denies all non-admin, non-HR, non-manager roles and redacts timestamps to null', () => {
    for (const roleId of [7, 8, 9, 10, 11, 12, 13, 15, 16]) {
      const emp = { roleIds: [roleId] };
      expect(canSeeAnyLastLogin(emp)).toBe(false);
      expect(canViewLastLogin(emp, 7)).toBe(false);
      expect(redactLastLogin(emp, 7, TS)).toBeNull();
    }
    expect(redactLastLogin(null, 7, TS)).toBeNull();
  });
});
