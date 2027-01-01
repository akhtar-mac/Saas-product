/**
 * Admin-only AI API configuration and intelligent content generation service.
 * Supports Google Gemini, OpenAI, Anthropic Claude, and Ollama.
 * API keys are never exposed in full to client responses.
 */
import { prisma } from '../config/db.js';
import { type Actor, createInbox } from './data.js';
import { MarketingRuleError } from './policy.js';

export interface AdminAiConfigResponse {
  provider: 'gemini' | 'openai' | 'anthropic' | 'ollama';
  model: string;
  has_gemini_key: boolean;
  gemini_key_preview: string | null;
  has_openai_key: boolean;
  openai_key_preview: string | null;
  has_anthropic_key: boolean;
  anthropic_key_preview: string | null;
  ollama_base_url: string;
  ollama_model: string;
  has_ollama_key: boolean;
  postiz_base_url: string;
  has_postiz_key: boolean;
  postiz_key_preview: string | null;
  updated_at?: string;
  updated_by_name?: string | null;
}

export interface SaveAiConfigInput {
  provider?: 'gemini' | 'openai' | 'anthropic' | 'ollama';
  model?: string;
  gemini_api_key?: string;
  openai_api_key?: string;
  anthropic_api_key?: string;
  ollama_base_url?: string;
  ollama_model?: string;
  ollama_api_key?: string;
  postiz_base_url?: string;
  postiz_api_key?: string;
}

export interface GeneratePostInput {
  channel: string;
  platform?: string | null;
  topic?: string;
  taxTheme?: string;
  audience?: string;
  tone?: string;
  cta?: string;
}

function maskKey(key: string | null | undefined): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

interface RawAiConfigRow {
  id: number;
  provider: string;
  gemini_api_key: string | null;
  openai_api_key: string | null;
  anthropic_api_key: string | null;
  ollama_base_url: string | null;
  ollama_model: string | null;
  ollama_api_key: string | null;
  model: string | null;
  postiz_base_url: string | null;
  postiz_api_key: string | null;
  updated_by: bigint | null;
  updated_by_name: string | null;
  updated_at: Date;
}

async function getRawConfigRow(): Promise<RawAiConfigRow | null> {
  try {
    const rows = await prisma.$queryRawUnsafe<RawAiConfigRow[]>(
      `SELECT * FROM mkt_auto_ai_config WHERE id = 1 LIMIT 1`
    );
    return rows[0] || null;
  } catch {
    return null;
  }
}

export async function getAdminAiConfig(): Promise<AdminAiConfigResponse> {
  const row = await getRawConfigRow();

  const geminiKey = row?.gemini_api_key || process.env.GEMINI_API_KEY || '';
  const openaiKey = row?.openai_api_key || process.env.OPENAI_API_KEY || '';
  const anthropicKey = row?.anthropic_api_key || process.env.ANTHROPIC_API_KEY || '';
  const postizKey = row?.postiz_api_key || process.env.POSTIZ_API_KEY || '';
  const ollamaKey = row?.ollama_api_key || process.env.OLLAMA_API_KEY || '';

  const provider = (row?.provider as any) || 'gemini';
  const model =
    row?.model ||
    (provider === 'gemini'
      ? 'gemini-2.0-flash'
      : provider === 'openai'
        ? 'gpt-4o-mini'
        : 'claude-3-5-haiku-20241022');

  return {
    provider,
    model,
    has_gemini_key: Boolean(geminiKey),
    gemini_key_preview: maskKey(geminiKey),
    has_openai_key: Boolean(openaiKey),
    openai_key_preview: maskKey(openaiKey),
    has_anthropic_key: Boolean(anthropicKey),
    anthropic_key_preview: maskKey(anthropicKey),
    ollama_base_url:
      row?.ollama_base_url || process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
    ollama_model: row?.ollama_model || process.env.OLLAMA_MODEL || 'llama3.2',
    has_ollama_key: Boolean(ollamaKey),
    postiz_base_url: row?.postiz_base_url || process.env.POSTIZ_BASE_URL || 'http://localhost:4007',
    has_postiz_key: Boolean(postizKey),
    postiz_key_preview: maskKey(postizKey),
    updated_at: row?.updated_at?.toISOString(),
    updated_by_name: row?.updated_by_name,
  };
}

export async function saveAdminAiConfig(
  input: SaveAiConfigInput,
  actor: Actor
): Promise<AdminAiConfigResponse> {
  const current = await getRawConfigRow();

  const provider = input.provider || current?.provider || 'gemini';
  const model = input.model || current?.model || 'gemini-2.0-flash';

  // Only overwrite keys if provided and not just the mask
  const gemini_api_key =
    input.gemini_api_key && !input.gemini_api_key.includes('••••')
      ? input.gemini_api_key.trim()
      : (current?.gemini_api_key ?? null);
  const openai_api_key =
    input.openai_api_key && !input.openai_api_key.includes('••••')
      ? input.openai_api_key.trim()
      : (current?.openai_api_key ?? null);
  const anthropic_api_key =
    input.anthropic_api_key && !input.anthropic_api_key.includes('••••')
      ? input.anthropic_api_key.trim()
      : (current?.anthropic_api_key ?? null);
  const ollama_base_url =
    input.ollama_base_url !== undefined
      ? input.ollama_base_url.trim()
      : (current?.ollama_base_url ?? 'http://localhost:11434');
  const ollama_model =
    input.ollama_model !== undefined
      ? input.ollama_model.trim()
      : (current?.ollama_model ?? 'llama3.2');
  const ollama_api_key =
    input.ollama_api_key && !input.ollama_api_key.includes('••••')
      ? input.ollama_api_key.trim()
      : (current?.ollama_api_key ?? null);
  const postiz_base_url =
    input.postiz_base_url !== undefined
      ? input.postiz_base_url.trim()
      : (current?.postiz_base_url ?? 'http://localhost:4007');
  const postiz_api_key =
    input.postiz_api_key && !input.postiz_api_key.includes('••••')
      ? input.postiz_api_key.trim()
      : (current?.postiz_api_key ?? null);

  if (current) {
    await prisma.$executeRawUnsafe(
      `UPDATE mkt_auto_ai_config SET
        provider = ?,
        model = ?,
        gemini_api_key = ?,
        openai_api_key = ?,
        anthropic_api_key = ?,
        ollama_base_url = ?,
        ollama_model = ?,
        ollama_api_key = ?,
        postiz_base_url = ?,
        postiz_api_key = ?,
        updated_by = ?,
        updated_by_name = ?,
        updated_at = NOW(3)
      WHERE id = 1`,
      provider,
      model,
      gemini_api_key,
      openai_api_key,
      anthropic_api_key,
      ollama_base_url,
      ollama_model,
      ollama_api_key,
      postiz_base_url,
      postiz_api_key,
      actor.id ?? null,
      actor.name ?? null
    );
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO mkt_auto_ai_config
        (id, provider, model, gemini_api_key, openai_api_key, anthropic_api_key, ollama_base_url, ollama_model, ollama_api_key, postiz_base_url, postiz_api_key, updated_by, updated_by_name, updated_at)
      VALUES
        (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(3))`,
      provider,
      model,
      gemini_api_key,
      openai_api_key,
      anthropic_api_key,
      ollama_base_url,
      ollama_model,
      ollama_api_key,
      postiz_base_url,
      postiz_api_key,
      actor.id ?? null,
      actor.name ?? null
    );
  }

  // Update process.env in-memory so services pick up changes immediately
  if (postiz_base_url) process.env.POSTIZ_BASE_URL = postiz_base_url;
  if (postiz_api_key) process.env.POSTIZ_API_KEY = postiz_api_key;
  if (ollama_base_url) process.env.OLLAMA_BASE_URL = ollama_base_url;
  if (ollama_model) process.env.OLLAMA_MODEL = ollama_model;

  return getAdminAiConfig();
}

export async function testAiConnection(input?: {
  provider?: string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}) {
  const row = await getRawConfigRow();
  const provider = input?.provider || row?.provider || 'gemini';
  const start = Date.now();

  if (provider === 'gemini') {
    const key =
      input?.apiKey && !input.apiKey.includes('••••')
        ? input.apiKey
        : row?.gemini_api_key || process.env.GEMINI_API_KEY;
    if (!key) throw new MarketingRuleError(400, 'Gemini API key is not configured.');
    const model = input?.model || row?.model || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: 'Respond with exactly: "Gemini AI connection verified for ETaxwala."' },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new MarketingRuleError(
        res.status,
        `Gemini API test failed (${res.status}): ${errText.slice(0, 200)}`
      );
    }
    const data: any = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Connected';
    return { success: true, provider: 'gemini', model, latencyMs: Date.now() - start, reply };
  }

  if (provider === 'openai') {
    const key =
      input?.apiKey && !input.apiKey.includes('••••')
        ? input.apiKey
        : row?.openai_api_key || process.env.OPENAI_API_KEY;
    if (!key) throw new MarketingRuleError(400, 'OpenAI API key is not configured.');
    const model = input?.model || row?.model || 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Say "OpenAI connection verified for ETaxwala."' }],
        max_tokens: 30,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new MarketingRuleError(
        res.status,
        `OpenAI test failed (${res.status}): ${errText.slice(0, 200)}`
      );
    }
    const data: any = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || 'Connected';
    return { success: true, provider: 'openai', model, latencyMs: Date.now() - start, reply };
  }

  if (provider === 'anthropic') {
    const key =
      input?.apiKey && !input.apiKey.includes('••••')
        ? input.apiKey
        : row?.anthropic_api_key || process.env.ANTHROPIC_API_KEY;
    if (!key) throw new MarketingRuleError(400, 'Anthropic API key is not configured.');
    const model = input?.model || row?.model || 'claude-3-5-haiku-20241022';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Say "Anthropic connection verified for ETaxwala."' }],
        max_tokens: 30,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new MarketingRuleError(
        res.status,
        `Anthropic test failed (${res.status}): ${errText.slice(0, 200)}`
      );
    }
    const data: any = await res.json();
    const reply = data?.content?.[0]?.text?.trim() || 'Connected';
    return { success: true, provider: 'anthropic', model, latencyMs: Date.now() - start, reply };
  }

  if (provider === 'ollama') {
    const baseUrl = input?.baseUrl || row?.ollama_base_url || 'http://localhost:11434';
    const model = input?.model || row?.ollama_model || 'llama3.2';
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/tags`).catch(() => null);
    if (!res || !res.ok) {
      throw new MarketingRuleError(
        503,
        `Ollama is not reachable at ${baseUrl}. Ensure Ollama is running locally.`
      );
    }
    return {
      success: true,
      provider: 'ollama',
      model,
      latencyMs: Date.now() - start,
      reply: `Ollama is running at ${baseUrl}`,
    };
  }

  throw new MarketingRuleError(400, `Unknown AI provider: ${provider}`);
}

export async function generateMarketingPost(input: GeneratePostInput, actor: Actor) {
  const row = await getRawConfigRow();
  const provider = row?.provider || 'gemini';
  const model = row?.model || (provider === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini');

  const channel = input.channel || 'social';
  const platform = input.platform || (channel === 'social' ? 'linkedin' : null);
  const topic =
    input.topic ||
    input.taxTheme ||
    'July Income Tax Return (ITR) Filing for Salaried and Business Owners';
  const audience = input.audience || 'Indian salaried individuals, MSME founders, and traders';
  const tone = input.tone || 'Professional, informative, encouraging, and clear';
  const cta =
    input.cta || 'Visit ETaxwala.com to file your taxes seamlessly or consult our CA team today!';

  const prompt = `You are a Chief Marketing Officer and Social Media Expert for ETaxwala (etaxwala.com), India's leading digital tax filing, GST, accounting, and compliance platform.

Generate an exceptionally engaging, high-conversion marketing post for:
- Channel: ${channel} ${platform ? `(${platform})` : ''}
- Core Topic: ${topic}
- Target Audience: ${audience}
- Tone: ${tone}
- Desired Call-To-Action (CTA): ${cta}

Key Brand Guidelines:
1. Emphasize peace of mind, speed, expert CA review, and maximum legal tax savings.
2. Structure the content with an attention-grabbing hook, 3-4 bulleted value points/tips, and an irresistible CTA.
3. Include relevant hashtags (#TaxFiling #ITR #ETaxwala #IncomeTaxIndia #GST #StartupIndia).
4. Do NOT use fake discount codes or promise illegal evasion.
5. Format your output strictly as JSON with this exact structure:
{
  "title": "Short compelling title / headline (max 100 chars)",
  "body": "Full ready-to-publish post text with emojis, bullet points, and hashtags (max 2500 chars)"
}`;

  let generatedTitle = `${topic.slice(0, 80)}`;
  let generatedBody = '';

  // Try calling the configured AI
  if (provider === 'gemini' && (row?.gemini_api_key || process.env.GEMINI_API_KEY)) {
    try {
      const key = row?.gemini_api_key || process.env.GEMINI_API_KEY!;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (res.ok) {
        const data: any = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (parsed.title) generatedTitle = parsed.title;
          if (parsed.body) generatedBody = parsed.body;
        }
      }
    } catch (e) {
      console.warn('Gemini generation fallback:', e);
    }
  } else if (provider === 'openai' && (row?.openai_api_key || process.env.OPENAI_API_KEY)) {
    try {
      const key = row?.openai_api_key || process.env.OPENAI_API_KEY!;
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
        }),
      });
      if (res.ok) {
        const data: any = await res.json();
        const rawText = data?.choices?.[0]?.message?.content;
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (parsed.title) generatedTitle = parsed.title;
          if (parsed.body) generatedBody = parsed.body;
        }
      }
    } catch (e) {
      console.warn('OpenAI generation fallback:', e);
    }
  }

  // Fallback intelligent template if no AI key configured or network call was skipped
  if (!generatedBody) {
    generatedBody = `🚨 Attention Taxpayers! Don't let tax deadlines stress you out. 🧾✨\n\nAre you ready for ${topic}? Filing your returns on time ensures zero penalties and hassle-free loan approvals!\n\n💡 Why file with ETaxwala?\n✅ 100% Paperless & Secure Digital Workflow\n✅ Handled & Verified by Certified CA Experts\n✅ Maximize your legal deductions (80C, 80D & HRA)\n✅ Dedicated support from filing to refund tracking\n\n👉 ${cta}\n\n#ETaxwala #IncomeTax #TaxSavings #ITR2026 #GSTCompliance #FinancialFreedom`;
  }

  // Create the draft item in the Morning Inbox
  const result = await createInbox(
    {
      channel,
      platform,
      title: generatedTitle,
      body: generatedBody,
    },
    actor
  );

  return {
    success: true,
    provider,
    model,
    item: result.item,
  };
}
