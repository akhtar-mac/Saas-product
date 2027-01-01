# Self-hosted Postiz

ETaxwala does not post to Facebook, Instagram, Google Business, or YouTube itself. It calls a Postiz server you run (`gitroomhq/postiz-app`) with `POSTIZ_BASE_URL` and `POSTIZ_API_KEY`.

This folder is a starting compose file. It uses placeholders. Put real values only in a `.env` on the VPS.

## What you set up

1. A VPS with Docker. Copy this folder there.
2. `cp .env.example .env` and replace every `change-me` value. Use a long `POSTIZ_JWT_SECRET`.
3. In Meta, Google Cloud, LinkedIn, and X, create apps whose redirect URL is your Postiz public URL. Paste those client ids and secrets into `.env`. Google Business uses the same Google OAuth client as YouTube inside Postiz.
4. `docker compose up -d`. Open `POSTIZ_PUBLIC_URL`, create the Postiz login, then Settings → API key.
5. On the ETaxwala API host, set:
   - `POSTIZ_BASE_URL` to the public origin (`https://postiz.example.com`, no `/api` suffix required)
   - `POSTIZ_API_KEY` to the key from step 4
   - `OLLAMA_BASE_URL`, optional `OLLAMA_API_KEY`, and `OLLAMA_MODEL` if you want the coach model
   - `MARKETING_AUTOMATION_WORKER=on` only when the scheduler should publish, sync analytics, and run the 8:00 AM IST coach
6. Apply `MIGRATION-MARKETING-AUTOMATION-2.sql` on the CRM database after a backup. Until that file is applied, the new screens show "No data yet" and stay in dry-run.

The master lock in the marketing desk stays on until someone with the Ads permission unlocks social posting. WhatsApp, SMS, email, and paid spend have no live sender in this build.

Upstream Postiz also ships Temporal with Elasticsearch. This compose starts Temporal with Postgres so scheduled posts have a worker. If a future Postiz image requires the full upstream stack, use the compose from [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) and keep the same environment variable names.
