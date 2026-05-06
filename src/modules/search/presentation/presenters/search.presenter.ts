import { SearchHit } from '../../domain/entities/search-hit';
import { SearchResult } from '../../application/search.use-case';

export const SearchPresenter = {
  toJson(r: SearchResult): unknown {
    return {
      results: r.results.map(toHitJson),
      stopped_at_tier: r.stoppedAtTier,
      tiers_walked: r.tiersWalked,
      tiers_skipped_empty: r.tiersSkippedEmpty,
    };
  },
  toHuman(r: SearchResult): string {
    if (r.results.length === 0) {
      return [
        '(no results)',
        `tiers walked:        ${r.tiersWalked.join(' → ') || '(none)'}`,
        `tiers skipped empty: ${r.tiersSkippedEmpty.join(', ') || '(none)'}`,
      ].join('\n');
    }
    const lines: string[] = [];
    for (const h of r.results) {
      lines.push(`[${h.tier}]  ${h.docName}  (sim=${h.similarity.toFixed(2)})`);
      lines.push(`  id: ${h.docId}`);
      const snippet = h.snippet.replace(/\s+/g, ' ').slice(0, 200);
      if (snippet) lines.push(`  ${snippet}${snippet.length >= 200 ? '…' : ''}`);
      lines.push('');
    }
    lines.push(`stopped at tier: ${r.stoppedAtTier ?? '(none)'}`);
    lines.push(`tiers walked:    ${r.tiersWalked.join(' → ')}`);
    if (r.tiersSkippedEmpty.length) lines.push(`skipped empty:   ${r.tiersSkippedEmpty.join(', ')}`);
    return lines.join('\n');
  },
};

function toHitJson(h: SearchHit) {
  return {
    tier: h.tier,
    doc_id: h.docId,
    title: h.docName,
    similarity: h.similarity,
    snippet: h.snippet,
  };
}
