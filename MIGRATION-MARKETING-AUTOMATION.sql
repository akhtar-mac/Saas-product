-- ============================================================================
-- ETaxwala CRM (dnyanvedh.com) — 1-Person + AI Marketing Automation
-- Add-only migration for MariaDB 10.5+ (live: 11.8.9-MariaDB-log)
-- Database: u571670246_etax_crm (shared with the old etaxwala.com Laravel app)
--
-- SAFETY
--   * CREATE TABLE IF NOT EXISTS only. No ALTER, no DROP, no UPDATE/DELETE,
--     no triggers, no foreign keys to old tables.
--   * Existing tables are never touched: leads, blogs, campaigns, ad_campaigns,
--     marketing_posts, webinars, users, staff_users.
--   * Re-running the file is a no-op.
--   * The API works without these tables (empty lists and "No data yet").
--   * External sending is not stored as "on". sms_enabled, whatsapp_enabled,
--     email_enabled and paid_spend_enabled default to 0 and the API refuses
--     to turn them on. Nothing in this migration sends SMS, WhatsApp, email,
--     or spends ad money.
--   * DO NOT RUN ON LIVE without the owner's approval and a full backup first.
-- ============================================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- 1. Campaigns for the 9-channel hub (8 organic + paid).
--    Paid rows keep hard daily/monthly spend caps and a manual launch lock.
--    Approving a launch does not spend money.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_campaigns` (
  `id`                   BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `name`                 VARCHAR(200)  NOT NULL,
  `channel`              VARCHAR(30)   NOT NULL COMMENT 'social, whatsapp, email, sms, blog, webinar, course, website, paid',
  `platform`             VARCHAR(30)   NULL COMMENT 'facebook, instagram, gmb, youtube, meta, google',
  `summary`              VARCHAR(2000) NULL,
  `daily_spend_cap`      DECIMAL(12,2) NULL COMMENT 'paid only; required before launch approval',
  `monthly_spend_cap`    DECIMAL(12,2) NULL COMMENT 'paid only; must be >= daily cap',
  `landing_url`          VARCHAR(500)  NULL,
  `audience`             VARCHAR(500)  NULL,
  `status`               VARCHAR(40)   NOT NULL DEFAULT 'draft' COMMENT 'draft, paused, archived, launch_requested_dry_run',
  `launch_approved`      TINYINT(1)    NOT NULL DEFAULT 0 COMMENT 'manual lock; 1 does not spend',
  `launch_approved_by`   BIGINT(20)    NULL,
  `launch_approved_at`   DATETIME(3)   NULL,
  `created_by`           BIGINT(20)    NULL,
  `created_by_name`      VARCHAR(150)  NULL,
  `created_at`           DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`           DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_campaigns_channel` (`channel`, `status`),
  KEY `idx_mkt_auto_campaigns_launch` (`launch_approved`, `channel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Morning approval inbox. One operator approves, edits, rejects, or
--    schedules AI drafts. Status changes never dispatch a message.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_inbox` (
  `id`                BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `channel`           VARCHAR(30)   NOT NULL,
  `platform`          VARCHAR(30)   NULL,
  `title`             VARCHAR(250)  NOT NULL,
  `body`              TEXT          NOT NULL,
  `status`            VARCHAR(20)   NOT NULL DEFAULT 'pending' COMMENT 'pending, edited, approved, rejected, scheduled',
  `scheduled_at`      DATETIME(3)   NULL COMMENT 'IST wall time chosen by the operator',
  `campaign_id`       BIGINT(20)    NULL,
  `decision_note`     VARCHAR(500)  NULL,
  `decided_by`        BIGINT(20)    NULL,
  `decided_by_name`   VARCHAR(150)  NULL,
  `decided_at`        DATETIME(3)   NULL,
  `created_by`        BIGINT(20)    NULL,
  `created_by_name`   VARCHAR(150)  NULL,
  `created_at`        DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_inbox_status` (`status`, `created_at`),
  KEY `idx_mkt_auto_inbox_channel` (`channel`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Funnel automation rules.
--    lead_generation: capture, content, webinar_promo
--    lead_nurturing: drip, webinar, course
--    client_retention: onboarding, renewal, compliance, review, referral
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_workflows` (
  `id`              BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `name`            VARCHAR(200)  NOT NULL,
  `stage`           VARCHAR(30)   NOT NULL COMMENT 'lead_generation, lead_nurturing, client_retention',
  `kind`            VARCHAR(40)   NOT NULL,
  `channel`         VARCHAR(30)   NOT NULL,
  `description`     VARCHAR(2000) NULL,
  `is_active`       TINYINT(1)    NOT NULL DEFAULT 1,
  `created_by`      BIGINT(20)    NULL,
  `created_by_name` VARCHAR(150)  NULL,
  `created_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_workflows_stage` (`stage`, `is_active`),
  KEY `idx_mkt_auto_workflows_channel` (`channel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. SMS (India DLT), WhatsApp, and email templates. Stored only.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_templates` (
  `id`               BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `channel`          VARCHAR(20)   NOT NULL COMMENT 'sms, whatsapp, email',
  `name`             VARCHAR(150)  NOT NULL,
  `dlt_template_id`  VARCHAR(64)   NULL COMMENT 'required for sms',
  `dlt_entity_id`    VARCHAR(64)   NULL,
  `sender_id`        VARCHAR(20)   NULL,
  `language`         VARCHAR(10)   NULL,
  `subject`          VARCHAR(200)  NULL COMMENT 'required for email',
  `body`             TEXT          NOT NULL,
  `status`           VARCHAR(20)   NOT NULL DEFAULT 'draft' COMMENT 'draft, retired',
  `created_by`       BIGINT(20)    NULL,
  `created_by_name`  VARCHAR(150)  NULL,
  `created_at`       DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_templates_channel` (`channel`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Training and courses (planning records; no checkout, no invites)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_courses` (
  `id`              BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `title`           VARCHAR(200)  NOT NULL,
  `summary`         VARCHAR(2000) NULL,
  `status`          VARCHAR(20)   NOT NULL DEFAULT 'draft' COMMENT 'draft, ready',
  `starts_on`       DATE          NULL,
  `created_by`      BIGINT(20)    NULL,
  `created_by_name` VARCHAR(150)  NULL,
  `created_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_courses_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Webinar plans owned by this workspace (legacy `webinars` is read-only
--    when that table already exists; this file does not change it)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_webinars` (
  `id`              BIGINT(20)    NOT NULL AUTO_INCREMENT,
  `title`           VARCHAR(200)  NOT NULL,
  `host_name`       VARCHAR(150)  NULL,
  `scheduled_at`    DATETIME(3)   NULL,
  `status`          VARCHAR(20)   NOT NULL DEFAULT 'draft' COMMENT 'draft, scheduled, completed',
  `notes`           VARCHAR(2000) NULL,
  `created_by`      BIGINT(20)    NULL,
  `created_by_name` VARCHAR(150)  NULL,
  `created_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_webinars_status` (`status`, `scheduled_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Brand brain: offers, tone, FAQs. One row (id = 1), written by the API.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_brand_brain` (
  `id`         TINYINT       NOT NULL,
  `offers`     TEXT          NULL,
  `tone`       TEXT          NULL,
  `faqs_json`  MEDIUMTEXT    NULL COMMENT 'JSON [{q, a}]',
  `updated_by` BIGINT(20)    NULL,
  `updated_at` DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Guardrails: IST quiet hours and per-contact frequency caps.
--    Sending flags stay 0. sending_mode stays dry_run.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_guardrails` (
  `id`                    TINYINT      NOT NULL,
  `quiet_start`           TIME         NOT NULL DEFAULT '21:00:00' COMMENT 'IST',
  `quiet_end`             TIME         NOT NULL DEFAULT '09:00:00' COMMENT 'IST',
  `timezone`              VARCHAR(40)  NOT NULL DEFAULT 'Asia/Kolkata',
  `max_sms_per_day`       SMALLINT     NOT NULL DEFAULT 1,
  `max_whatsapp_per_day`  SMALLINT     NOT NULL DEFAULT 1,
  `max_email_per_week`    SMALLINT     NOT NULL DEFAULT 3,
  `sms_enabled`           TINYINT(1)   NOT NULL DEFAULT 0,
  `whatsapp_enabled`      TINYINT(1)   NOT NULL DEFAULT 0,
  `email_enabled`         TINYINT(1)   NOT NULL DEFAULT 0,
  `paid_spend_enabled`    TINYINT(1)   NOT NULL DEFAULT 0,
  `sending_mode`          VARCHAR(20)  NOT NULL DEFAULT 'dry_run' COMMENT 'dry_run only',
  `updated_by`            BIGINT(20)   NULL,
  `updated_at`            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Audit of actions that could have sent or spent, but did not.
--    external_dispatched is always written as 0 by the API.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mkt_auto_dry_run_log` (
  `id`                   BIGINT(20)   NOT NULL AUTO_INCREMENT,
  `action`               VARCHAR(40)  NOT NULL COMMENT 'approve, schedule, launch',
  `channel`              VARCHAR(30)  NULL,
  `entity_type`          VARCHAR(40)  NOT NULL,
  `entity_id`            BIGINT(20)   NULL,
  `actor_id`             BIGINT(20)   NULL,
  `actor_name`           VARCHAR(150) NULL,
  `detail`               VARCHAR(500) NULL,
  `external_dispatched`  TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at`           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mkt_auto_dry_run_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- End of migration.
