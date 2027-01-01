-- Add-only tenant columns for the Etax-system sync.
-- Safe on MySQL 8 and MariaDB. The setup runner skips a column that already exists.

SET NAMES utf8mb4;

ALTER TABLE `staff_profiles`
  ADD COLUMN IF NOT EXISTS `exit_date` DATE NULL AFTER `joining_date`;

ALTER TABLE `hr_branches`
  ADD COLUMN IF NOT EXISTS `office_networks` VARCHAR(500) NULL AFTER `geofence_mode`;

ALTER TABLE `hr_punch_events`
  MODIFY COLUMN `latitude` DECIMAL(10,7) NULL,
  MODIFY COLUMN `longitude` DECIMAL(10,7) NULL;

CREATE TABLE IF NOT EXISTS `hr_attendance_settings` (
  `id` TINYINT NOT NULL,
  `require_location` TINYINT(1) NOT NULL DEFAULT 0,
  `allow_office_network` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `hr_attendance_settings` (`id`, `require_location`, `allow_office_network`)
SELECT 1, 0, 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `hr_attendance_settings` WHERE `id` = 1);

ALTER TABLE `jobs`
  ADD COLUMN IF NOT EXISTS `department` VARCHAR(100) NULL AFTER `posted_date`;

ALTER TABLE `jobs`
  ADD COLUMN IF NOT EXISTS `experience` VARCHAR(50) NULL AFTER `department`;

ALTER TABLE `disbursement_requests`
  ADD COLUMN IF NOT EXISTS `payee_phone` VARCHAR(30) NULL;

ALTER TABLE `hr_notifications`
  ADD COLUMN IF NOT EXISTS `read_at` DATETIME(3) NULL AFTER `is_read`;

ALTER TABLE `hr_attendance_settings`
  ADD COLUMN IF NOT EXISTS `enforce_geofence` TINYINT(1) NOT NULL DEFAULT 0 AFTER `allow_office_network`;
