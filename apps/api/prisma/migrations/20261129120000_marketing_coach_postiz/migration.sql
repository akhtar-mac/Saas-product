-- Additive marketing coach, channel policy, and Postiz/Ollama settings.
-- MySQL / MariaDB. Safe to re-run. Does not drop or rewrite existing rows.

CREATE TABLE IF NOT EXISTS `ma_coach_memory` (
  `id` INT NOT NULL,
  `brand_notes` TEXT NULL,
  `offers` TEXT NULL,
  `audience` TEXT NULL,
  `learnings` TEXT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ma_channel_policy` (
  `channel` VARCHAR(40) NOT NULL,
  `enabled` TINYINT NOT NULL DEFAULT 0,
  `mode` VARCHAR(20) NOT NULL DEFAULT 'needs_approval',
  PRIMARY KEY (`channel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ma_focus_items` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `run_date` DATE NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `reason` TEXT NOT NULL,
  `source` VARCHAR(20) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ma_post_attempts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `channel` VARCHAR(40) NOT NULL,
  `result` VARCHAR(20) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ma_coach_runs` (
  `run_date` DATE NOT NULL,
  `source` VARCHAR(20) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`run_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @sql = (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ma_guardrails' AND COLUMN_NAME = 'posting_enabled') = 0
    AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ma_guardrails') > 0,
    'ALTER TABLE `ma_guardrails` ADD COLUMN `posting_enabled` TINYINT NOT NULL DEFAULT 0',
    'SELECT 1'
  )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ma_approvals' AND COLUMN_NAME = 'id'
        AND EXTRA NOT LIKE '%auto_increment%') > 0,
    'ALTER TABLE `ma_approvals` MODIFY `id` INT NOT NULL AUTO_INCREMENT',
    'SELECT 1'
  )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ma_approvals' AND COLUMN_NAME = 'posted') = 0
    AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ma_approvals') > 0,
    'ALTER TABLE `ma_approvals` ADD COLUMN `posted` TINYINT NOT NULL DEFAULT 0',
    'SELECT 1'
  )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql = (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenant_settings' AND COLUMN_NAME = 'postiz_base_url') = 0
    AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenant_settings') > 0,
    'ALTER TABLE `tenant_settings` ADD COLUMN `postiz_base_url` VARCHAR(300) NULL, ADD COLUMN `postiz_api_key` TEXT NULL, ADD COLUMN `ollama_base_url` VARCHAR(300) NULL, ADD COLUMN `ollama_model` VARCHAR(120) NULL, ADD COLUMN `ollama_api_key` TEXT NULL',
    'SELECT 1'
  )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
