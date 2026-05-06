import { Dataset } from '../../domain/entities/dataset';

export interface DatasetJsonView {
  id: string;
  name: string;
  description: string | null;
  product_slug: string | null;
  document_count: number;
  chunk_count: number;
  embedding_model: string | null;
}

export const DatasetPresenter = {
  toJson(d: Dataset): DatasetJsonView {
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      product_slug: d.productSlug,
      document_count: d.documentCount,
      chunk_count: d.chunkCount,
      embedding_model: d.embeddingModel,
    };
  },

  toHumanTable(datasets: Dataset[], opts: { includeNonLorebook?: boolean } = {}): string {
    if (datasets.length === 0) {
      return opts.includeNonLorebook
        ? '(no datasets visible to this API key)'
        : '(no Lorebook products found)\nRun `lore setup-product <slug>` to create one, ' +
            'or `lore datasets --all` to inspect every dataset visible to the API key.';
    }
    const header = ['PRODUCT', 'NAME', 'DOCS', 'CHUNKS', 'EMBEDDING', 'ID'];
    const rows = datasets.map((d) => [
      d.productSlug ?? '-',
      d.name,
      String(d.documentCount),
      String(d.chunkCount),
      d.embeddingModel ?? '-',
      d.id,
    ]);
    const widths = header.map((h, i) =>
      Math.max(h.length, ...rows.map((r) => (r[i] as string).length)),
    );
    const fmt = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i] as number)).join('  ');
    return [fmt(header), ...rows.map(fmt)].join('\n');
  },
};
