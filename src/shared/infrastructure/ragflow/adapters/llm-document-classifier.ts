import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { Classification, ClassifierInput, DocumentClassifier } from '@/modules/audit';
import { RagflowClient } from '../ragflow.client';
import { RagflowChatCompletionsClient } from './ragflow-chat-completions.client';

// Doc-types the classifier is allowed to suggest. Mirrors SPEC §3.1's
// vocabulary minus `note` (notes are managed via `lore notes`, not `lore tag`).
const ALLOWED_DOC_TYPES = [
  'spec',
  'architecture',
  'api-reference',
  'runbook',
  'guide',
  'adr',
  'onboarding',
  'other',
] as const;

// Lenient response schema. The LLM may legitimately answer with either:
//   - { doc_types: ["runbook", "guide"], reasoning: "..." }   (preferred — list)
//   - { doc_type:  "runbook",            reasoning: "..." }   (singular fallback)
// Both shapes get normalized to an ordered array in `parseClassification`.
const ResponseSchema = z
  .object({
    doc_types: z.union([z.array(z.string()), z.string()]).optional(),
    doc_type: z.string().optional(),
    reasoning: z.string().optional(),
  })
  .passthrough();

// Hard cap on what we send to the LLM. Cheap models still cost per-token; for
// classification, the first few KB give the model plenty to go on.
const MAX_CONTENT_CHARS = 4000;

const SYSTEM_PROMPT = `You are tagging a documentation file for a codebase indexing system called Lorebook.
Your only job: identify which document types this file matches, ordered most-applicable first.

A document can plausibly fit multiple types — for example, a PASSWORD_RESET runbook is both a "runbook" (operational procedure) and an "api-reference" (it documents the reset endpoint). When that's the case, list them all in the order you'd recommend.

Allowed doc_types (use only these — anything else is rejected):
- "spec":          a technical specification or design document
- "architecture":  high-level system architecture, component diagrams, layered descriptions
- "api-reference": reference documentation for an API (endpoints, schemas, SDK usage)
- "runbook":       operational procedures, on-call playbooks, incident response
- "guide":         how-to / tutorial / walkthrough for a user or developer
- "adr":           Architecture Decision Record — captures a deliberate choice and its tradeoffs
- "onboarding":    new-engineer onboarding material, environment setup
- "other":         doesn't fit any of the above

Read the document content carefully — title alone is not enough. Look at structure, sections, intent.

Respond with a single JSON object on one line, no prose, no markdown fences, no commentary:
{"doc_types": ["primary_type", "secondary_type", ...], "reasoning": "one short sentence explaining why these types fit"}`;

@Injectable()
export class LlmDocumentClassifier implements DocumentClassifier {
  constructor(
    private readonly llm: RagflowChatCompletionsClient,
    private readonly client: RagflowClient,
  ) {}

  // The classifier is always "available" — Lorebook routes through whatever
  // LLM the user has configured in RAGFlow. If RAGFlow has no LLM configured,
  // `complete()` will fail per-doc and the classifier returns null (manual
  // fallback per doc). No upfront probing — keeps the happy path fast.
  isAvailable(): boolean {
    return true;
  }

  async classify(input: ClassifierInput): Promise<Classification | null> {
    let body: string;
    try {
      body = await this.client.downloadDocumentText(input.datasetId, input.documentId);
    } catch {
      // Doc fetch failed — can't classify. Caller falls back to manual picker.
      return null;
    }

    const truncated = body.length > MAX_CONTENT_CHARS ? `${body.slice(0, MAX_CONTENT_CHARS)}\n…[truncated]` : body;
    const userPrompt =
      `Document filename: ${input.filename}\n\n` +
      `Document content (first ${truncated.length} chars):\n---\n${truncated}\n---`;

    let raw: string;
    try {
      raw = await this.llm.complete({
        system: SYSTEM_PROMPT,
        user: userPrompt,
        temperature: 0.0,
        responseFormat: 'json_object',
      });
    } catch {
      return null;
    }

    return this.parseClassification(raw);
  }

  // Tries to extract a valid Classification from the LLM's reply. Resilient to
  // common deviations — fenced code blocks, leading prose, single string vs
  // array — because not every OpenAI-compatible provider honors
  // `response_format: json_object`.
  private parseClassification(raw: string): Classification | null {
    const json = extractJsonObject(raw);
    if (!json) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      return null;
    }
    const result = ResponseSchema.safeParse(parsed);
    if (!result.success) return null;

    const candidates = collectCandidates(result.data);
    const valid = candidates
      .map((s) => s.trim().toLowerCase())
      .filter((s) => (ALLOWED_DOC_TYPES as readonly string[]).includes(s));
    // Dedupe while preserving order — LLM may legitimately list "runbook" twice.
    const ordered = Array.from(new Set(valid));
    if (ordered.length === 0) return null;

    return {
      docTypeSuggestions: ordered,
      reasoning: (result.data.reasoning ?? '').trim(),
    };
  }
}

// Pull all the shape-variants the LLM might answer with into a flat candidate
// list. Order matters — primary-most-applicable first.
function collectCandidates(data: { doc_types?: string[] | string; doc_type?: string }): string[] {
  if (Array.isArray(data.doc_types)) return data.doc_types.filter((s) => typeof s === 'string');
  if (typeof data.doc_types === 'string') return [data.doc_types];
  if (typeof data.doc_type === 'string') return [data.doc_type];
  return [];
}

// Pull the first JSON object out of a string. Handles ```json fences, leading
// prose, and trailing commentary — common LLM output quirks.
function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  return text.slice(start, end + 1);
}
