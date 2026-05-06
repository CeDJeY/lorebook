import { Injectable } from '@nestjs/common';
import { LorebookConfigService } from '../../config/lorebook.config';
import { RagflowClient } from '../ragflow.client';

// Reuses the LLM that's already configured in RAGFlow (Settings → Model
// Providers in the UI). Routes through RAGFlow's `chats_openai/{chat_id}/chat/completions`
// passthrough — that endpoint is OpenAI-shaped end-to-end.
//
// Setup is one-time and automatic: on the first call, this client looks for a
// chat assistant named `_lorebook_classifier`. If absent, it creates one with
// no datasets attached (pure LLM passthrough — no retrieval cost). The chat id
// is cached in-memory for the rest of the process.

const CLASSIFIER_CHAT_NAME = '_lorebook_classifier';
const CLASSIFIER_CHAT_DESCRIPTION =
  'Auto-created by Lorebook for `lore tag` document classification. ' +
  'No datasets attached — pure LLM passthrough. Safe to delete; will be recreated on next use.';

export class LlmCallError extends Error {
  constructor(message: string, public readonly httpStatus: number, public readonly body?: string) {
    super(message);
    this.name = 'LlmCallError';
  }
}

@Injectable()
export class RagflowChatCompletionsClient {
  private cachedChatId: string | null = null;

  constructor(
    private readonly config: LorebookConfigService,
    private readonly client: RagflowClient,
  ) {}

  // Single-turn completion via RAGFlow's chats_openai passthrough. Throws on
  // network / API failures — the classifier catches and falls back to manual
  // selection per doc.
  async complete(args: {
    system?: string;
    user: string;
    temperature?: number;
    maxTokens?: number;
    responseFormat?: 'json_object';
  }): Promise<string> {
    const chatId = await this.ensureClassifierChat();

    const messages: { role: string; content: string }[] = [];
    if (args.system) messages.push({ role: 'system', content: args.system });
    messages.push({ role: 'user', content: args.user });

    const body: Record<string, unknown> = {
      // RAGFlow ignores the `model` field — the chat is bound to a specific
      // LLM at creation time — but the OpenAI shape requires the field.
      model: 'ragflow-default',
      messages,
      temperature: args.temperature ?? 0.1,
      stream: false,
    };
    if (args.maxTokens !== undefined) body.max_tokens = args.maxTokens;
    // `response_format: json_object` is silently ignored by RAGFlow's
    // passthrough on most LLM providers. The classifier's prompt already
    // requests JSON explicitly, so this is harmless.
    if (args.responseFormat === 'json_object') body.response_format = { type: 'json_object' };

    const cfg = this.config.get();
    const path = `/api/v1/chats_openai/${encodeURIComponent(chatId)}/chat/completions`;
    let res: Response;
    try {
      res = await fetch(`${cfg.apiBase}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
          ...cfg.extraHeaders,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      throw new LlmCallError(`Network error calling RAGFlow LLM passthrough: ${cause}`, 0);
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new LlmCallError(
        `RAGFlow LLM passthrough failed (HTTP ${res.status}): ${text.slice(0, 200)}`,
        res.status,
        text,
      );
    }

    let parsed: { choices?: { message?: { content?: string } }[] };
    try {
      parsed = (await res.json()) as typeof parsed;
    } catch {
      throw new LlmCallError(`RAGFlow LLM returned non-JSON response`, res.status);
    }

    const content = parsed.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length === 0) {
      throw new LlmCallError(
        `RAGFlow LLM response had no content (shape: ${JSON.stringify(parsed).slice(0, 200)})`,
        res.status,
      );
    }
    return content;
  }

  // Find or create the dedicated `_lorebook_classifier` chat in RAGFlow.
  // Cached in-memory for the rest of the process so subsequent classifier
  // calls don't list+create on every doc.
  private async ensureClassifierChat(): Promise<string> {
    if (this.cachedChatId) return this.cachedChatId;

    const chats = await this.client.listChats();
    const existing = chats.find((c) => c.name === CLASSIFIER_CHAT_NAME);
    if (existing) {
      this.cachedChatId = existing.id;
      return existing.id;
    }

    const created = await this.client.createChat({
      name: CLASSIFIER_CHAT_NAME,
      description: CLASSIFIER_CHAT_DESCRIPTION,
    });
    this.cachedChatId = created.id;
    return created.id;
  }
}
