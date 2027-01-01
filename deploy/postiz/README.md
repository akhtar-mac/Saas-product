# Postiz on the client VPS

This CRM talks to a self-hosted [Postiz](https://docs.postiz.com/public-api/introduction) instance. It does not ship an API key.

1. Copy `docker-compose.yml` and replace every `CHANGE_ME` value.
2. Add the Temporal services from the current [postiz-docker-compose](https://github.com/gitroomhq/postiz-docker-compose) file. Current Postiz images expect `TEMPORAL_ADDRESS`.
3. In the Postiz UI, create the OAuth apps for Facebook, Instagram, Google Business Profile, YouTube, LinkedIn, and X. Those client ids stay in Postiz, not in this repo.
4. Copy the Postiz API key from its settings.
5. On the CRM API set:

```
POSTIZ_BASE_URL=http://127.0.0.1:4007
POSTIZ_API_KEY=replace-with-the-postiz-key
```

Or save the same values under CRM → Workspace settings → Automation. The key is encrypted and the settings screen only shows a mask.

The CRM calls:

- `GET {POSTIZ_BASE_URL}/api/public/v1/integrations` to list connected channels
- `GET {POSTIZ_BASE_URL}/api/public/v1/social/{identifier}` to open the OAuth URL
- `POST {POSTIZ_BASE_URL}/api/public/v1/posts` to schedule an approved social post

The `Authorization` header is the raw API key, which is what the Postiz public API documents.
