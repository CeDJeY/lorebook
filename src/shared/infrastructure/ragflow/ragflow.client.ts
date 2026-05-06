import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { LorebookConfigService } from '../config/lorebook.config';
import {
  RagflowMetadataCondition,
  assertOperatorsValid,
} from './types/conditions';
import {
  CreateChatResponseSchema,
  CreateDatasetResponseSchema,
  ListChatsResponseSchema,
  ListDatasetsResponseSchema,
  ListDocumentsResponseSchema,
  MyLlmsResponseSchema,
  RagflowChat,
  RagflowChunk,
  RagflowDataset,
  RagflowDocAgg,
  RagflowDocument,
  RetrieveResponseSchema,
  SimpleEnvelopeSchema,
  UploadResponseSchema,
} from './types/responses';

export class RagflowApiError extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number,
    public readonly ragflowCode: number | null,
    public readonly endpoint: string,
  ) {
    super(message);
    this.name = 'RagflowApiError';
  }
}

@Injectable()
export class RagflowClient {
  constructor(private readonly config: LorebookConfigService) {}

  async listDatasets(): Promise<RagflowDataset[]> {
    const envelope = await this.get('/api/v1/datasets', ListDatasetsResponseSchema);
    return envelope.data ?? [];
  }

  // Single-dataset fetch. v0.25.0 supports `?id=` only — `/datasets/{id}` returns 404.
  async getDatasetById(id: string): Promise<RagflowDataset | null> {
    const envelope = await this.get(
      `/api/v1/datasets?id=${encodeURIComponent(id)}`,
      ListDatasetsResponseSchema,
    );
    return envelope.data?.[0] ?? null;
  }

  async createDataset(args: {
    name: string;
    description?: string;
    embeddingModel: string;
    permission?: 'me' | 'team';
    chunkMethod?: string;
    parserConfig?: Record<string, unknown>;
  }): Promise<RagflowDataset> {
    const body: Record<string, unknown> = {
      name: args.name,
      embedding_model: args.embeddingModel,
      permission: args.permission ?? 'me',
      chunk_method: args.chunkMethod ?? 'naive',
    };
    if (args.description) body.description = args.description;
    if (args.parserConfig) body.parser_config = args.parserConfig;
    const envelope = await this.post('/api/v1/datasets', CreateDatasetResponseSchema, body);
    if (!envelope.data) {
      throw new RagflowApiError('Create returned empty data envelope', 200, 0, '/api/v1/datasets');
    }
    return envelope.data;
  }

  // Lists embedding models the tenant has configured. Uses the legacy `/v1/llm/my_llms`
  // path (undocumented in the public API reference but verified working in v0.25.0).
  // Returns an empty list on any error rather than throwing — callers fall back to
  // free-form input.
  async listMyEmbeddingModels(): Promise<string[]> {
    try {
      const envelope = await this.get('/v1/llm/my_llms', MyLlmsResponseSchema);
      const out: string[] = [];
      for (const [factory, info] of Object.entries(envelope.data ?? {})) {
        for (const llm of info.llm ?? []) {
          if (llm.type === 'embedding') {
            // RAGFlow's embedding_model field uses `<name>@<factory>` form.
            out.push(`${llm.name}@${factory}`);
          }
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  async listDocuments(
    datasetId: string,
    opts: { keywords?: string; pageSize?: number } = {},
  ): Promise<RagflowDocument[]> {
    const params = new URLSearchParams();
    if (opts.keywords) params.set('keywords', opts.keywords);
    params.set('page', '1');
    params.set('page_size', String(opts.pageSize ?? 100));
    const envelope = await this.get(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/documents?${params.toString()}`,
      ListDocumentsResponseSchema,
    );
    return envelope.data?.docs ?? [];
  }

  // Vector + metadata-filtered retrieval. `metadata_condition` is sent as a
  // real JSON object in the body — note the GET-vs-POST serialization difference
  // documented in CLAUDE.md.
  async retrieve(args: {
    question: string;
    datasetIds: string[];
    metadataCondition?: RagflowMetadataCondition;
    topK?: number;
    similarityThreshold?: number;
    vectorSimilarityWeight?: number;
  }): Promise<{ chunks: RagflowChunk[]; docAggs: RagflowDocAgg[]; total: number }> {
    if (args.metadataCondition) assertOperatorsValid(args.metadataCondition);
    const body: Record<string, unknown> = {
      question: args.question,
      dataset_ids: args.datasetIds,
      top_k: args.topK ?? 50,
      similarity_threshold: args.similarityThreshold ?? 0.2,
      vector_similarity_weight: args.vectorSimilarityWeight ?? 0.3,
    };
    if (args.metadataCondition) body.metadata_condition = args.metadataCondition;
    const envelope = await this.post('/api/v1/retrieval', RetrieveResponseSchema, body);
    return {
      chunks: envelope.data?.chunks ?? [],
      docAggs: normalizeDocAggs(envelope.data?.doc_aggs),
      total: envelope.data?.total ?? 0,
    };
  }

  // Uploads a document via multipart form, optionally setting per-doc
  // `meta_fields` afterwards.
  //
  // RAGFlow v0.25.0 does NOT accept `meta_fields` in the multipart form
  // (verified live — silently ignored: upload succeeds but meta stays `{}`).
  // So when metaFields is provided we follow up with a PATCH call.
  // The two-step shape is intentional in this API; we expose it as one method
  // because callers always want the combined "upload-and-tag" outcome.
  async uploadDocument(
    datasetId: string,
    filename: string,
    content: string,
    metaFields?: Record<string, unknown>,
  ): Promise<RagflowDocument> {
    const cfg = this.config.get();
    const path = `/api/v1/datasets/${encodeURIComponent(datasetId)}/documents`;
    const form = new FormData();
    form.append('file', new Blob([content], { type: 'text/markdown' }), filename);

    let res: Response;
    try {
      // Don't include Content-Type — fetch sets the correct multipart boundary.
      const headers = { ...this.headers() };
      delete (headers as Record<string, string>)['Content-Type'];
      res = await fetch(`${cfg.apiBase}${path}`, { method: 'POST', headers, body: form });
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      throw new RagflowApiError(`Network error calling ${path}: ${cause}`, 0, null, path);
    }

    let raw: unknown;
    try {
      raw = await res.json();
    } catch {
      throw new RagflowApiError(`Non-JSON response from ${path} (HTTP ${res.status})`, res.status, null, path);
    }
    const parsed = UploadResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new RagflowApiError(
        `Unexpected response shape from ${path}: ${parsed.error.message}`,
        res.status,
        null,
        path,
      );
    }
    if (parsed.data.code !== 0) {
      throw new RagflowApiError(
        `RAGFlow error ${parsed.data.code} from ${path}: ${parsed.data.message ?? 'no message'}`,
        res.status,
        parsed.data.code,
        path,
      );
    }
    const data = parsed.data.data;
    if (!data) throw new RagflowApiError(`Upload to ${path} returned empty data envelope.`, res.status, 0, path);
    const doc = Array.isArray(data) ? (data[0] as RagflowDocument) : data;

    // Two-step "upload-and-tag" — see method-level comment for why this can't
    // happen in one call against v0.25.0.
    if (metaFields && Object.keys(metaFields).length > 0) {
      await this.patchDocument(datasetId, doc.id, { meta_fields: metaFields });
    }
    return doc;
  }

  // Bulk delete by id list. RAGFlow accepts DELETE on the collection with a JSON body.
  async deleteDocuments(datasetId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.request(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/documents`,
      SimpleEnvelopeSchema,
      { method: 'DELETE', body: JSON.stringify({ ids }) },
    );
  }

  // Trigger parse + chunk + embed for one or more uploaded documents. Without
  // this, an uploaded doc sits at chunk_count=0 and is invisible to retrieval.
  // The endpoint returns immediately; parsing runs async on the server. Verified
  // live (2026-05-03): doc reaches `run=DONE` in a few seconds for small text.
  async parseDocuments(datasetId: string, documentIds: string[]): Promise<void> {
    if (documentIds.length === 0) return;
    await this.request(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/chunks`,
      SimpleEnvelopeSchema,
      { method: 'POST', body: JSON.stringify({ document_ids: documentIds }) },
    );
  }

  // List chat assistants. Used by the RAGFlow-backed LLM classifier to find
  // (or create) its dedicated `_lorebook_classifier` chat.
  async listChats(): Promise<RagflowChat[]> {
    const envelope = await this.get('/api/v1/chats', ListChatsResponseSchema);
    return envelope.data?.chats ?? [];
  }

  // Create a chat assistant with no datasets attached (no retrieval — pure LLM
  // passthrough). RAGFlow lets us call /chats_openai/{id}/chat/completions
  // against this chat as an OpenAI-shaped endpoint that uses whichever LLM the
  // user has configured in RAGFlow's settings.
  async createChat(args: { name: string; description?: string }): Promise<RagflowChat> {
    const body: Record<string, unknown> = { name: args.name };
    if (args.description) body.description = args.description;
    const envelope = await this.post('/api/v1/chats', CreateChatResponseSchema, body);
    if (!envelope.data) {
      throw new RagflowApiError('createChat returned empty data envelope', 200, 0, '/api/v1/chats');
    }
    return envelope.data;
  }

  // PATCH /datasets/{id}/documents/{doc_id} — replace arbitrary doc fields.
  //
  // Important semantics (verified live, RAGFlow v0.25.0):
  //   - The verb MUST be PATCH. PUT returns 405 Method Not Allowed.
  //   - For nested objects like `meta_fields`, PATCH **replaces the whole
  //     object**, it does NOT merge. Callers that want to add a field to
  //     existing meta must read first, merge in code, then PATCH the whole.
  async patchDocument(
    datasetId: string,
    documentId: string,
    patch: Record<string, unknown>,
  ): Promise<void> {
    await this.request(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}/documents/${encodeURIComponent(documentId)}`,
      SimpleEnvelopeSchema,
      { method: 'PATCH', body: JSON.stringify(patch) },
    );
  }

  // Find a single document by id within a dataset. RAGFlow has no `?id=` query
  // on this endpoint, so we page through. v1 caps at 1000 — fine for typical
  // Lorebook datasets; revisit if note volumes blow past that.
  async getDocumentById(datasetId: string, documentId: string): Promise<RagflowDocument | null> {
    const docs = await this.listDocuments(datasetId, { pageSize: 1000 });
    return docs.find((d) => d.id === documentId) ?? null;
  }

  // Returns the document's binary content as a UTF-8 string (callers parse JSON if applicable).
  // The endpoint serves `application/octet-stream`; HTTP 200 with bytes for success.
  async downloadDocumentText(datasetId: string, documentId: string): Promise<string> {
    const cfg = this.config.get();
    const path = `/api/v1/datasets/${encodeURIComponent(datasetId)}/documents/${encodeURIComponent(documentId)}`;
    let res: Response;
    try {
      res = await fetch(`${cfg.apiBase}${path}`, { method: 'GET', headers: this.headers() });
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      throw new RagflowApiError(`Network error calling ${path}: ${cause}`, 0, null, path);
    }
    if (!res.ok) {
      throw new RagflowApiError(`Document download failed (HTTP ${res.status})`, res.status, null, path);
    }
    return res.text();
  }

  // ---------- internal HTTP helpers ----------

  private headers(): Record<string, string> {
    const cfg = this.config.get();
    return {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      ...cfg.extraHeaders,
    };
  }

  private async get<T extends z.ZodTypeAny>(path: string, schema: T): Promise<z.infer<T>> {
    return this.request(path, schema, { method: 'GET' });
  }

  private async post<T extends z.ZodTypeAny>(
    path: string,
    schema: T,
    body: unknown,
  ): Promise<z.infer<T>> {
    return this.request(path, schema, { method: 'POST', body: JSON.stringify(body) });
  }

  private async request<T extends z.ZodTypeAny>(
    path: string,
    schema: T,
    init: RequestInit,
  ): Promise<z.infer<T>> {
    const cfg = this.config.get();
    const url = `${cfg.apiBase}${path}`;
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers: { ...this.headers(), ...(init.headers ?? {}) } });
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      throw new RagflowApiError(`Network error calling ${path}: ${cause}`, 0, null, path);
    }

    let raw: unknown;
    try {
      raw = await res.json();
    } catch {
      throw new RagflowApiError(
        `Non-JSON response from ${path} (HTTP ${res.status})`,
        res.status,
        null,
        path,
      );
    }

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      // Common cause: LOREBOOK_API_BASE points at something that isn't the
      // RAGFlow REST API (e.g. the MCP host). Detect a JSON response that
      // simply lacks RAGFlow's envelope (`code` field) and explain what to fix.
      const looksLikeJsonButNotRagflow =
        raw !== null && typeof raw === 'object' && !('code' in (raw as Record<string, unknown>));
      const hint = looksLikeJsonButNotRagflow
        ? ` This usually means LOREBOOK_API_BASE (${this.config.get().apiBase}) doesn't point at a RAGFlow REST API. Verify it with: curl -i "$LOREBOOK_API_BASE/api/v1/datasets" — a real RAGFlow returns {"code":0,...}.`
        : '';
      throw new RagflowApiError(
        `Unexpected response shape from ${path}: ${parsed.error.message}.${hint}`,
        res.status,
        null,
        path,
      );
    }

    // RAGFlow returns HTTP 200 even on logical errors; check the envelope code.
    const envelope = parsed.data as { code?: number; message?: string };
    if (typeof envelope.code === 'number' && envelope.code !== 0) {
      throw new RagflowApiError(
        `RAGFlow error ${envelope.code} from ${path}: ${envelope.message ?? 'no message'}`,
        res.status,
        envelope.code,
        path,
      );
    }

    return parsed.data;
  }
}

// `doc_aggs` ships in two shapes depending on the RAGFlow build/path:
//   - array form: [{doc_id, doc_name, count}, ...]
//   - object/dict form: { <doc_id>: {doc_name, count} } or `{}` (empty)
// Normalize to array form so downstream code stays simple. Skip entries we
// can't make a useful agg out of (no doc_name) — better to drop them silently
// than to surface garbage.
function normalizeDocAggs(raw: unknown): RagflowDocAgg[] {
  if (Array.isArray(raw)) return raw as RagflowDocAgg[];
  if (raw && typeof raw === 'object') {
    const out: RagflowDocAgg[] = [];
    for (const [docId, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const docName = typeof v.doc_name === 'string' ? v.doc_name : null;
      if (!docName) continue;
      const count = typeof v.count === 'number' ? v.count : undefined;
      out.push({ doc_id: docId, doc_name: docName, count });
    }
    return out;
  }
  return [];
}
