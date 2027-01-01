-- ============================================================================
-- ETaxwala CRM — Employee self-service attendance (GPS punch, geofence,
-- leave balances, in-app notifications, document wallet)
-- Add-only migration for MariaDB 10.5+ (live: 11.8.9-MariaDB-log)
-- Database: u571670246_etax_crm (shared with the old etaxwala.com Laravel app)
--
-- SAFETY
--   * CREATE TABLE IF NOT EXISTS and one guarded ADD COLUMN only.
--   * No DROP, no MODIFY, no UPDATE/DELETE of existing rows, no triggers,
--     no foreign keys (including none to old tables).
--   * Re-running the file is a no-op.
--   * The API works before this file is applied: punch, quotas, documents and
--     notifications say the tables are not added yet. Existing profile, shift,
--     holiday and leave screens keep working.
--   * DO NOT RUN ON LIVE without the owner's approval and a full backup first.
--   * Apply MIGRATION-HRMS-PROFILE.sql first if you want the self_punch flag
--     on the daily sheet. This file still succeeds when that table is absent.
-- ============================================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- 1. GPS punch log. One check-in and one check-out per person per day.
--    Times are UTC (inserted with UTC_TIMESTAMP). The app shows them in IST.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_attendance_punches` (
  `id`               BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source`      ENUM('users','staff_users') NOT NULL,
  `user_id`          BIGINT(20)   NOT NULL,
  `punch_date`       DATE         NOT NULL COMMENT 'IST calendar date',
  `punch_type`       ENUM('in','out') NOT NULL,
  `punched_at`       DATETIME(3)  NOT NULL COMMENT 'UTC',
  `lat`              DECIMAL(10,7) NULL,
  `lng`              DECIMAL(10,7) NULL,
  `accuracy_m`       DECIMAL(8,1) NULL,
  `address`          VARCHAR(500) NULL,
  `address_fallback` TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1 = coordinates, address lookup did not return a place',
  `ip`               VARCHAR(64)  NULL,
  `user_agent`       VARCHAR(400) NULL,
  `device_label`     VARCHAR(120) NULL,
  `inside_geofence`  TINYINT(1)   NULL COMMENT 'NULL = no office fence configured',
  `branch_id`        INT(11)      NULL,
  `distance_m`       INT(11)      NULL,
  `late_minutes`     SMALLINT     NULL,
  `early_minutes`    SMALLINT     NULL,
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_punch_once` (`user_source`, `user_id`, `punch_date`, `punch_type`),
  KEY `idx_hr_punch_date` (`punch_date`, `punch_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Office locations. radius_m = 0 or NULL lat means the fence is not used.
--    is_active = 0 keeps the row (history) and takes it out of the check.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_office_branches` (
  `id`                INT(11)      NOT NULL AUTO_INCREMENT,
  `name`              VARCHAR(120) NOT NULL,
  `address`           VARCHAR(300) NULL,
  `lat`               DECIMAL(10,7) NULL,
  `lng`               DECIMAL(10,7) NULL,
  `radius_m`          INT(11)      NOT NULL DEFAULT 150,
  `is_active`         TINYINT(1)   NOT NULL DEFAULT 1,
  `created_by_source` ENUM('users','staff_users') NULL,
  `created_by_id`     BIGINT(20)   NULL,
  `created_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hr_branch_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Which office an employee is measured against. No row = any active office.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_staff_branches` (
  `user_source` ENUM('users','staff_users') NOT NULL,
  `user_id`     BIGINT(20) NOT NULL,
  `branch_id`   INT(11)    NOT NULL,
  `updated_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_source`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Punch policy. One row (id = 1), written by HR from the attendance board.
--    Missing row means: location required, geofence not enforced.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_attendance_settings` (
  `id`                 TINYINT      NOT NULL,
  `require_location`   TINYINT(1)   NOT NULL DEFAULT 1,
  `enforce_geofence`   TINYINT(1)   NOT NULL DEFAULT 0,
  `updated_by_source`  ENUM('users','staff_users') NULL,
  `updated_by_id`      BIGINT(20)   NULL,
  `updated_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Yearly leave quota per type. No row = quota not set (apply is blocked
--    for that type, except Leave Without Pay which the app treats as unlimited).
--    Per-person override for the same year lives in hr_leave_allocations.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_leave_quotas` (
  `leave_type`        VARCHAR(20)  NOT NULL,
  `year`              SMALLINT     NOT NULL,
  `allocated`         DECIMAL(5,1) NOT NULL DEFAULT 0,
  `unlimited`         TINYINT(1)   NOT NULL DEFAULT 0,
  `updated_by_source` ENUM('users','staff_users') NULL,
  `updated_by_id`     BIGINT(20)   NULL,
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`leave_type`, `year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_leave_allocations` (
  `user_source`       ENUM('users','staff_users') NOT NULL,
  `user_id`           BIGINT(20)   NOT NULL,
  `leave_type`        VARCHAR(20)  NOT NULL,
  `year`              SMALLINT     NOT NULL,
  `allocated`         DECIMAL(5,1) NOT NULL DEFAULT 0,
  `updated_by_source` ENUM('users','staff_users') NULL,
  `updated_by_id`     BIGINT(20)   NULL,
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_source`, `user_id`, `leave_type`, `year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. In-app notifications only (no SMS, WhatsApp or email).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_notifications` (
  `id`          BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source` ENUM('users','staff_users') NOT NULL,
  `user_id`     BIGINT(20)   NOT NULL,
  `kind`        VARCHAR(40)  NOT NULL,
  `title`       VARCHAR(160) NOT NULL,
  `body`        VARCHAR(500) NULL,
  `href`        VARCHAR(200) NULL,
  `ref_type`    VARCHAR(40)  NULL,
  `ref_id`      BIGINT(20)   NULL,
  `read_at`     DATETIME(3)  NULL,
  `created_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hr_notif_user` (`user_source`, `user_id`, `read_at`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Employee document wallet. doc_number is stored for the file; the API
--    only ever returns a masked value (Aadhaar / PAN).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hr_employee_documents` (
  `id`                  BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source`         ENUM('users','staff_users') NOT NULL,
  `user_id`             BIGINT(20)   NOT NULL,
  `doc_type`            VARCHAR(30)  NOT NULL COMMENT 'aadhaar, pan, offer_letter, induction, other',
  `title`               VARCHAR(150) NOT NULL,
  `doc_number`          VARCHAR(40)  NULL,
  `file_name`           VARCHAR(180) NULL,
  `mime`                VARCHAR(80)  NULL,
  `size_bytes`          INT(11)      NULL,
  `status`              ENUM('pending','verified') NOT NULL DEFAULT 'pending',
  `uploaded_by_source`  ENUM('users','staff_users') NULL,
  `uploaded_by_id`      BIGINT(20)   NULL,
  `verified_by_source`  ENUM('users','staff_users') NULL,
  `verified_by_id`      BIGINT(20)   NULL,
  `verified_by_name`    VARCHAR(150) NULL,
  `verified_at`         DATETIME(3)  NULL,
  `created_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hr_docs_user` (`user_source`, `user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Flag on the existing daily sheet. Guarded: skipped when the profile
--    migration has not created hr_attendance_records yet. Never modifies
--    a column that is already there.
-- ----------------------------------------------------------------------------
SET @hrms_att_sql := (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hr_attendance_records') = 1
    AND (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hr_attendance_records'
        AND COLUMN_NAME = 'self_punch') = 0,
    'ALTER TABLE `hr_attendance_records` ADD COLUMN `self_punch` TINYINT(1) NULL DEFAULT NULL COMMENT ''1 when the latest mark was an employee GPS punch''',
    'DO 0'
  )
);
PREPARE hrms_att_stmt FROM @hrms_att_sql;
EXECUTE hrms_att_stmt;
DEALLOCATE PREPARE hrms_att_stmt;

-- End of migration.
