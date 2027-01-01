-- ============================================================================
-- ETaxwala CRM — optional Date of Exit on staff profiles
-- Add-only migration for MariaDB 10.5+ (live: 11.8.9-MariaDB-log)
-- Database: u571670246_etax_crm (shared with the old etaxwala.com Laravel app)
--
-- SAFETY
--   * One guarded ADD COLUMN only. No DROP, no MODIFY, no UPDATE/DELETE of
--     existing rows, no triggers, no foreign keys (including none to old tables).
--   * The old tables `users`, `staff_users` and `profile` are never touched.
--   * Re-running the file is a no-op.
--   * Saving an exit date only records the date. It does not deactivate the
--     account, block login, or change ID card status.
--   * The API works before this file is applied: exit date is omitted until
--     the column exists. Existing joining date and HR screens keep working.
--   * Apply MIGRATION-HRMS-PROFILE.sql first if staff_profiles is not there yet.
--     This file still succeeds when that table is absent.
--   * DO NOT RUN ON LIVE without the owner's approval and a full backup first.
-- ============================================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- Optional last working day / notice-period end. NULL = still employed or
-- not recorded. Future dates are allowed. HR / Admin fill or clear it.
-- ----------------------------------------------------------------------------
SET @hrms_exit_sql := (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff_profiles') = 1
    AND (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff_profiles'
        AND COLUMN_NAME = 'exit_date') = 0,
    'ALTER TABLE `staff_profiles` ADD COLUMN `exit_date` DATE NULL COMMENT ''optional last working day; does not change account status'' AFTER `joining_date`',
    'DO 0'
  )
);
PREPARE hrms_exit_stmt FROM @hrms_exit_sql;
EXECUTE hrms_exit_stmt;
DEALLOCATE PREPARE hrms_exit_stmt;

-- End of migration.
