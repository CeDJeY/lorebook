import { InternalTier } from '@/shared/domain';

// One annotated chunk-level result. The tier is added by SearchUseCase when
// fanning out across tier filters — the adapter just returns plain hits.
export class SearchHit {
  constructor(
    public readonly tier: InternalTier,
    public readonly docId: string,        // user-facing form: <product-slug>:<doc_raw_id>
    public readonly docName: string,
    public readonly snippet: string,
    public readonly similarity: number,
  ) {}
}
