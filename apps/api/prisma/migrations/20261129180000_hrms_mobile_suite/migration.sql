-- HRMS mobile suite: GPS punch, branches and geofence, shift definitions,
-- leave quotas and balances, document wallet, in-app notifications.
-- Add-only. CREATE TABLE IF NOT EXISTS. No DROP, no column changes.
-- Safe to re-run. Do not point this file at a live etaxwala or dnyanvedh database.
--
-- The four base HR tables are created here when a tenant has not applied
-- MIGRATION-HRMS-PROFILE.sql yet. If they already exist, these statements are skipped.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `staff_profiles` (
  `id`                         BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source`                ENUM('users','staff_users') NOT NULL,
  `user_id`                    BIGINT(20)   NOT NULL,
  `employee_code`              VARCHAR(30)  NULL,
  `profile_photo`              VARCHAR(255) NULL,
  `designation`                VARCHAR(120) NULL,
  `department`                 VARCHAR(100) NULL,
  `work_location`              VARCHAR(120) NULL,
  `employment_type`            VARCHAR(20)  NULL,
  `joining_date`               DATE         NULL,
  `reporting_manager_source`   ENUM('users','staff_users') NULL,
  `reporting_manager_id`       BIGINT(20)   NULL,
  `shift_start`                TIME         NULL,
  `shift_end`                  TIME         NULL,
  `shift_locked`               TINYINT(1)   NOT NULL DEFAULT 0,
  `shift_updated_at`           DATETIME(3)  NULL,
  `shift_updated_by_source`    ENUM('users','staff_users') NULL,
  `shift_updated_by_id`        BIGINT(20)   NULL,
  `late_grace_minutes`         SMALLINT     NULL,
  `weekly_off_days`            VARCHAR(60)  NULL,
  `dob`                        DATE         NULL,
  `gender`                     VARCHAR(20)  NULL,
  `blood_group`                VARCHAR(10)  NULL,
  `personal_email`             VARCHAR(150) NULL,
  `alt_phone`                  VARCHAR(20)  NULL,
  `current_address`            VARCHAR(500) NULL,
  `permanent_address`          VARCHAR(500) NULL,
  `emergency_contact_name`     VARCHAR(120) NULL,
  `emergency_contact_relation` VARCHAR(60)  NULL,
  `emergency_contact_phone`    VARCHAR(20)  NULL,
  `about`                      VARCHAR(2000) NULL,
  `id_card_status`             ENUM('active','suspended','exited') NOT NULL DEFAULT 'active',
  `updated_by_source`          ENUM('users','staff_users') NULL,
  `updated_by_id`              BIGINT(20)   NULL,
  `created_at`                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_staff_profiles_principal` (`user_source`, `user_id`),
  UNIQUE KEY `uq_staff_profiles_emp_code` (`employee_code`),
  KEY `idx_staff_profiles_dept` (`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_attendance_records` (
  `id`               BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source`      ENUM('users','staff_users') NOT NULL,
  `user_id`          BIGINT(20)   NOT NULL,
  `attendance_date`  DATE         NOT NULL,
  `status`           ENUM('present','half_day','absent','leave','holiday','week_off','wfh','late') NOT NULL,
  `leave_type`       VARCHAR(20)  NULL,
  `half_day_slot`    ENUM('first_half','second_half') NULL,
  `check_in_time`    TIME         NULL,
  `check_out_time`   TIME         NULL,
  `late_minutes`     SMALLINT     NULL,
  `remarks`          VARCHAR(500) NULL,
  `source`           ENUM('hr_manual','holiday','leave_approved','system') NOT NULL DEFAULT 'hr_manual',
  `leave_request_id` BIGINT(20)   NULL,
  `marked_by_source` ENUM('users','staff_users') NULL,
  `marked_by_id`     BIGINT(20)   NULL,
  `marked_by_name`   VARCHAR(150) NULL,
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_att_user_date` (`user_source`, `user_id`, `attendance_date`),
  KEY `idx_hr_att_date_status` (`attendance_date`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_holidays` (
  `id`                INT(11)      NOT NULL AUTO_INCREMENT,
  `holiday_date`      DATE         NOT NULL,
  `title`             VARCHAR(150) NOT NULL,
  `holiday_type`      ENUM('public','company','optional') NOT NULL DEFAULT 'public',
  `description`       VARCHAR(500) NULL,
  `is_active`         TINYINT(1)   NOT NULL DEFAULT 1,
  `created_by_source` ENUM('users','staff_users') NULL,
  `created_by_id`     BIGINT(20)   NULL,
  `created_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hr_holidays_date` (`holiday_date`, `is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_leave_requests` (
  `id`                 BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source`        ENUM('users','staff_users') NOT NULL,
  `user_id`            BIGINT(20)   NOT NULL,
  `user_name`          VARCHAR(150) NULL,
  `leave_type`         VARCHAR(20)  NOT NULL,
  `from_date`          DATE         NOT NULL,
  `to_date`            DATE         NOT NULL,
  `is_half_day`        TINYINT(1)   NOT NULL DEFAULT 0,
  `half_day_slot`      ENUM('first_half','second_half') NULL,
  `total_days`         DECIMAL(5,1) NOT NULL DEFAULT 1.0,
  `reason`             VARCHAR(1000) NOT NULL,
  `status`             ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `reviewed_by_source` ENUM('users','staff_users') NULL,
  `reviewed_by_id`     BIGINT(20)   NULL,
  `reviewed_by_name`   VARCHAR(150) NULL,
  `reviewed_at`        DATETIME(3)  NULL,
  `review_remark`      VARCHAR(500) NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hr_leave_user` (`user_source`, `user_id`, `status`),
  KEY `idx_hr_leave_status_from` (`status`, `from_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_branches` (
  `id`              INT          NOT NULL AUTO_INCREMENT,
  `name`            VARCHAR(120) NOT NULL,
  `address`         VARCHAR(300) NULL,
  `latitude`        DECIMAL(10,7) NULL,
  `longitude`       DECIMAL(10,7) NULL,
  `radius_meters`   INT          NOT NULL DEFAULT 150,
  `geofence_mode`   ENUM('off','flag','block') NOT NULL DEFAULT 'flag',
  `is_active`       TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_branches_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_branch_assignments` (
  `id`          BIGINT(20) NOT NULL AUTO_INCREMENT,
  `user_source` ENUM('users','staff_users') NOT NULL,
  `user_id`     BIGINT(20) NOT NULL,
  `branch_id`   INT        NOT NULL,
  `created_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_branch_person` (`user_source`, `user_id`),
  KEY `idx_hr_branch_assign_branch` (`branch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_shifts` (
  `id`             INT          NOT NULL AUTO_INCREMENT,
  `name`           VARCHAR(80)  NOT NULL,
  `start_time`     TIME         NOT NULL,
  `end_time`       TIME         NOT NULL,
  `grace_minutes`  SMALLINT     NOT NULL DEFAULT 30,
  `is_active`      TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_shifts_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_shift_assignments` (
  `id`          BIGINT(20) NOT NULL AUTO_INCREMENT,
  `user_source` ENUM('users','staff_users') NOT NULL,
  `user_id`     BIGINT(20) NOT NULL,
  `shift_id`    INT        NOT NULL,
  `created_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_shift_person` (`user_source`, `user_id`),
  KEY `idx_hr_shift_assign_shift` (`shift_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_leave_types` (
  `id`            INT          NOT NULL AUTO_INCREMENT,
  `type_key`      VARCHAR(20)  NOT NULL,
  `label`         VARCHAR(80)  NOT NULL,
  `annual_quota`  DECIMAL(6,1) NULL COMMENT 'NULL = unlimited',
  `is_active`     TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at`    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_leave_type` (`type_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `hr_leave_types` (`type_key`, `label`, `annual_quota`)
SELECT 'CL', 'Casual Leave', 12 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_leave_types` WHERE `type_key` = 'CL');
INSERT INTO `hr_leave_types` (`type_key`, `label`, `annual_quota`)
SELECT 'SL', 'Sick Leave', 8 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_leave_types` WHERE `type_key` = 'SL');
INSERT INTO `hr_leave_types` (`type_key`, `label`, `annual_quota`)
SELECT 'EL', 'Earned Leave', 15 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_leave_types` WHERE `type_key` = 'EL');
INSERT INTO `hr_leave_types` (`type_key`, `label`, `annual_quota`)
SELECT 'LWP', 'Leave Without Pay', NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_leave_types` WHERE `type_key` = 'LWP');
INSERT INTO `hr_leave_types` (`type_key`, `label`, `annual_quota`)
SELECT 'COMP_OFF', 'Comp Off', 4 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_leave_types` WHERE `type_key` = 'COMP_OFF');
INSERT INTO `hr_leave_types` (`type_key`, `label`, `annual_quota`)
SELECT 'OTHER', 'Other', NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_leave_types` WHERE `type_key` = 'OTHER');

CREATE TABLE IF NOT EXISTS `hr_leave_balances` (
  `id`          BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source` ENUM('users','staff_users') NOT NULL,
  `user_id`     BIGINT(20)   NOT NULL,
  `leave_type`  VARCHAR(20)  NOT NULL,
  `year`        SMALLINT     NOT NULL,
  `allocated`   DECIMAL(6,1) NULL COMMENT 'NULL = use the leave type quota',
  `used_days`   DECIMAL(6,1) NOT NULL DEFAULT 0,
  `updated_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_leave_balance` (`user_source`, `user_id`, `leave_type`, `year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_employee_documents` (
  `id`               BIGINT(20)  NOT NULL AUTO_INCREMENT,
  `user_source`      ENUM('users','staff_users') NOT NULL,
  `user_id`          BIGINT(20)  NOT NULL,
  `doc_type`         VARCHAR(40) NOT NULL,
  `label`            VARCHAR(80) NULL,
  `masked_number`    VARCHAR(40) NOT NULL DEFAULT '',
  `number_last4`     VARCHAR(8)  NULL,
  `number_hash`      CHAR(64)    NULL,
  `status`           ENUM('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING',
  `review_remark`    VARCHAR(300) NULL,
  `reviewed_by_name` VARCHAR(150) NULL,
  `reviewed_at`      DATETIME(3) NULL,
  `created_at`       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_doc_person_type` (`user_source`, `user_id`, `doc_type`),
  KEY `idx_hr_doc_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_notifications` (
  `id`          BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `user_source` ENUM('users','staff_users') NOT NULL,
  `user_id`     BIGINT(20)   NOT NULL,
  `kind`        VARCHAR(40)  NOT NULL,
  `title`       VARCHAR(160) NOT NULL,
  `body`        VARCHAR(500) NOT NULL,
  `ref_key`     VARCHAR(80)  NOT NULL,
  `is_read`     TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hr_notif` (`user_source`, `user_id`, `kind`, `ref_key`),
  KEY `idx_hr_notif_user` (`user_source`, `user_id`, `is_read`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hr_punch_events` (
  `id`                   BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `user_source`          ENUM('users','staff_users') NOT NULL,
  `user_id`              BIGINT(20)    NOT NULL,
  `punch_date`           DATE          NOT NULL,
  `action`               ENUM('in','out') NOT NULL,
  `latitude`             DECIMAL(10,7) NOT NULL,
  `longitude`            DECIMAL(10,7) NOT NULL,
  `accuracy_meters`      INT           NULL,
  `address`              VARCHAR(300)  NOT NULL,
  `address_source`       ENUM('provider','coordinates') NOT NULL DEFAULT 'coordinates',
  `geofence_status`      ENUM('inside','outside','skipped') NOT NULL DEFAULT 'skipped',
  `distance_meters`      INT           NULL,
  `branch_id`            INT           NULL,
  `late_minutes`         SMALLINT      NULL,
  `early_leave_minutes`  SMALLINT      NULL,
  `created_at`           DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hr_punch_person_date` (`user_source`, `user_id`, `punch_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
