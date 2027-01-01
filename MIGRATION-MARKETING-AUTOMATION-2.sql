-- ============================================================================
-- ETaxwala CRM — Marketing automation phase 2 (Postiz, coach, posting modes)
-- Add-only migration for MariaDB 10.5+ (live: 11.8.9-MariaDB-log)
-- Database: u571670246_etax_crm
--
-- SAFETY
--   * CREATE TABLE IF NOT EXISTS only. No ALTER, no DROP, no UPDATE/DELETE
--     of existing rows, no triggers, no foreign keys to old tables.
--   * MIGRATION-MARKETING-AUTOMATION.sql tables are not modified.
--   * Re-running the file is a no-op.
--   * The API works without these tables (dry-run, empty lists, "No data yet").
--   * Nothing in this file sends a message or spends money.
--   * DO NOT RUN ON LIVE without the owner's approval and a full backup first.
-- ============================================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- 1. Master kill switch. locked = 1 means every external action stays dry-run.
--    Missing row is treated as locked by the API.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_kill_switch` (
  `id`         TINYINT      NOT NULL,
  `locked`     TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1 = dry-run for every channel',
  `updated_by` BIGINT(20)   NULL,
  `updated_at` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Per-channel posting mode. needs_approval is the default.
--    external_enabled stays 0 for WhatsApp, SMS, email, and paid until set.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_channel_settings` (
  `id`               INT(11)     NOT NULL AUTO_INCREMENT,
  `channel`          VARCHAR(30) NOT NULL,
  `mode`             VARCHAR(20) NOT NULL DEFAULT 'needs_approval' COMMENT 'needs_approval, auto',
  `external_enabled` TINYINT(1)  NOT NULL DEFAULT 0,
  `daily_cap`        SMALLINT    NULL COMMENT 'NULL = code default',
  `updated_by`       BIGINT(20)  NULL,
  `updated_at`       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mkt_auto_channel_settings` (`channel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Connected social accounts mirrored from self-hosted Postiz.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_postiz_accounts` (
  `id`                    BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `postiz_integration_id` VARCHAR(80)  NOT NULL,
  `provider`              VARCHAR(40)  NOT NULL COMMENT 'facebook, instagram, gmb, youtube, linkedin, x, ...',
  `name`                  VARCHAR(200) NULL,
  `profile`               VARCHAR(200) NULL,
  `picture_url`           VARCHAR(500) NULL,
  `disabled`              TINYINT(1)   NOT NULL DEFAULT 0,
  `status`                VARCHAR(20)  NOT NULL DEFAULT 'connected' COMMENT 'connected, expired, not_connected',
  `last_synced_at`        DATETIME(3)  NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mkt_postiz_integration` (`postiz_integration_id`),
  KEY `idx_mkt_postiz_provider` (`provider`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. One row per inbox item that was actually handed to Postiz.
--    Dry-run attempts are not stored here, so a later unlock can still publish.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_publish_attempts` (
  `id`             BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `inbox_id`       BIGINT(20)   NOT NULL,
  `outcome`        VARCHAR(20)  NOT NULL COMMENT 'started, published, scheduled, error',
  `postiz_post_id` VARCHAR(80)  NULL,
  `detail`         VARCHAR(500) NULL,
  `created_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mkt_publish_inbox` (`inbox_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Post and account analytics pulled back from Postiz.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_post_analytics` (
  `id`             BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `postiz_post_id` VARCHAR(80)  NOT NULL,
  `integration_id` VARCHAR(80)  NULL,
  `platform`       VARCHAR(40)  NULL,
  `state`          VARCHAR(30)  NULL,
  `publish_at`     DATETIME(3)  NULL,
  `release_url`    VARCHAR(500) NULL,
  `impressions`    INT(11)      NULL,
  `likes`          INT(11)      NULL,
  `comments`       INT(11)      NULL,
  `shares`         INT(11)      NULL,
  `metrics_json`   MEDIUMTEXT   NULL,
  `synced_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mkt_post_analytics_post` (`postiz_post_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mkt_auto_account_analytics` (
  `id`             BIGINT(20)  NOT NULL AUTO_INCREMENT,
  `integration_id` VARCHAR(80) NOT NULL,
  `platform`       VARCHAR(40) NULL,
  `snapshot_date`  DATE        NOT NULL,
  `impressions`    INT(11)     NULL,
  `followers`      INT(11)     NULL,
  `engagement`     INT(11)     NULL,
  `metrics_json`   MEDIUMTEXT  NULL,
  `synced_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mkt_account_analytics_day` (`integration_id`, `snapshot_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Marketing Perfectionist Memory: brand, learnings, daily coach runs.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_brand_memory` (
  `id`         TINYINT      NOT NULL,
  `offers`     TEXT         NULL,
  `audience`   TEXT         NULL,
  `tone`       TEXT         NULL,
  `goals`      TEXT         NULL,
  `updated_by` BIGINT(20)   NULL,
  `updated_at` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mkt_auto_learnings` (
  `id`           BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `period_start` DATE         NULL,
  `period_end`   DATE         NULL,
  `summary`      VARCHAR(2000) NULL,
  `worked`       VARCHAR(2000) NULL,
  `failed`       VARCHAR(2000) NULL,
  `source`       VARCHAR(20)  NOT NULL DEFAULT 'coach',
  `created_at`   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_learnings_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mkt_auto_coach_runs` (
  `id`          BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `run_date`    DATE         NOT NULL COMMENT 'IST date, one daily run',
  `configured`  TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1 = Ollama answered',
  `focus_json`  MEDIUMTEXT   NULL,
  `note`        VARCHAR(500) NULL,
  `created_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mkt_coach_run_date` (`run_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- End of migration.
