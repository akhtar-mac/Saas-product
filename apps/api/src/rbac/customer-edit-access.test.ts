import { describe, it, expect } from 'vitest';
import { expandRoleDefaults } from './catalog.js';

describe('Manage Customer edit access', () => {
  it('lets Operations Manager and Operations Assistant edit customers', () => {
    for (const roleId of [3, 12]) {
      expect(expandRoleDefaults(roleId)).toContain('operations:customers_edit');
    }
  });

  it('does not give Operations Assistant delete access', () => {
    expect(expandRoleDefaults(12)).not.toContain('operations:customers_delete');
  });
});
