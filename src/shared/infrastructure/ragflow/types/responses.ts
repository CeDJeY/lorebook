import { z } from 'zod';

// Envelope returned by every RAGFlow REST endpoint: `{ code, data, message }`.
// `code === 0` is success; anything else is an error and `message` carries the reason.
export const RagflowEnvelopeSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    code: z.number(),
    data: data.optional(),
    message: z.string().optional(),
  });

export const RagflowMetadataFieldSchema = z.object({
  key: z.string(),
  description: z.string().optional().default(''),
  enum: z.array(z.string()).optional().default([]),
});
export type RagflowMetadataField = z.infer<typeof RagflowMetadataFieldSchema>;

export const RagflowParserConfigSchema = z
  .object({
    metadata: z.array(RagflowMetadataFieldSchema).optional(),
  })
  .passthrough();

export const RagflowDatasetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  document_count: z.number().optional(),
  chunk_count: z.number().optional(),
  embedding_model: z.string().optional(),
  create_date: z.string().optional(),
  parser_config: RagflowParserConfigSchema.optional(),
});

export type RagflowDataset = z.infer<typeof RagflowDatasetSchema>;

export const ListDatasetsResponseSchema = RagflowEnvelopeSchema(z.array(RagflowDatasetSchema));

export const RagflowDocumentSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().optional(),
  type: z.string().optional(),
  meta_fields: z.record(z.unknown()).optional(),
  // Indexing state. Used by `lore tag` to decide whether to trigger a parse
  // after writing meta_fields — an untagged-and-unparsed doc has chunk_count=0
  // and is invisible to retrieval until parsing completes. `run` is RAGFlow's
  // own state tag: typically null/UNSTART/RUNNING/DONE/FAIL.
  chunk_count: z.number().optional(),
  run: z.string().nullable().optional(),
});
export type RagflowDocument = z.infer<typeof RagflowDocumentSchema>;

export const ListDocumentsResponseSchema = RagflowEnvelopeSchema(
  z.object({
    docs: z.array(RagflowDocumentSchema).optional(),
    total: z.number().optional(),
  }),
);

// Retrieval response. Live v0.25.0 emits two different shapes for `doc_aggs`
// depending on the server's serializer path:
//   - array form:  [{doc_name, doc_id, count}, ...]              (most calls)
//   - object form: { <doc_id>: {doc_name, count}, ... } or {}    (sometimes; verified in the wild)
// We accept either and normalize to the array form in the client. Don't tighten
// without checking with a live `lore search` first — silent Zod failure here
// breaks every retrieval-backed command (search, list-with-query, notes search).
export const RagflowChunkSchema = z
  .object({
    id: z.string().optional(),
    content_with_weight: z.string().optional(),
    document_id: z.string().optional(),
    document_keyword: z.string().optional(),
    docnm_kwd: z.string().optional(),
    similarity: z.number().optional(),
    vector_similarity: z.number().optional(),
    term_similarity: z.number().optional(),
    important_kwd: z.array(z.string()).optional(),
  })
  .passthrough();
export type RagflowChunk = z.infer<typeof RagflowChunkSchema>;

export const RagflowDocAggSchema = z
  .object({
    doc_name: z.string(),
    doc_id: z.string(),
    count: z.number().optional(),
  })
  .passthrough();
export type RagflowDocAgg = z.infer<typeof RagflowDocAggSchema>;

// Either array form or object/dict form; client normalizes.
export const RagflowDocAggsSchema = z.union([
  z.array(RagflowDocAggSchema),
  z.record(z.unknown()),
]);

export const RetrieveResponseSchema = RagflowEnvelopeSchema(
  z.object({
    chunks: z.array(RagflowChunkSchema).optional(),
    doc_aggs: RagflowDocAggsSchema.optional(),
    total: z.number().optional(),
  }),
);

// Upload returns either an array of newly-created docs (older RAGFlow) or a
// single doc object. Handle both.
export const UploadResponseSchema = RagflowEnvelopeSchema(
  z.union([z.array(RagflowDocumentSchema), RagflowDocumentSchema]),
);

// Bulk delete returns an empty envelope on success (data omitted).
export const SimpleEnvelopeSchema = z.object({
  code: z.number(),
  data: z.unknown().optional(),
  message: z.string().optional(),
});

// `POST /api/v1/datasets` — create. Same shape as a single GET item.
export const CreateDatasetResponseSchema = RagflowEnvelopeSchema(RagflowDatasetSchema);

// `GET /v1/llm/my_llms` (legacy non-`/api/v1/` path — undocumented but stable in
// v0.25.0). Shape: `{ <factory>: { llm: [{ name, type, ... }, ...] } }`.
export const MyLlmEntrySchema = z
  .object({
    name: z.string(),
    type: z.string(),
  })
  .passthrough();
export const MyLlmsResponseSchema = z.object({
  code: z.number(),
  data: z.record(
    z.object({
      llm: z.array(MyLlmEntrySchema).optional().default([]),
    }).passthrough(),
  ).optional(),
  message: z.string().optional(),
});

// Chats list. RAGFlow returns `{chats: [...], total: N}` (verified live).
export const RagflowChatSchema = z
  .object({
    id: z.string(),
    name: z.string(),
  })
  .passthrough();
export type RagflowChat = z.infer<typeof RagflowChatSchema>;

export const ListChatsResponseSchema = RagflowEnvelopeSchema(
  z.object({
    chats: z.array(RagflowChatSchema).optional().default([]),
    total: z.number().optional(),
  }),
);

export const CreateChatResponseSchema = RagflowEnvelopeSchema(RagflowChatSchema);
