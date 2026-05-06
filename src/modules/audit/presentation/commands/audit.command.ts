import { Command, CommandRunner, Option } from 'nest-commander';
import { AuditNoManifestError, AuditReport, AuditUseCase } from '../../application/audit.use-case';

interface AuditOptions {
  json?: boolean;
}

@Command({
  name: 'audit',
  description:
    "Inspect the user product's documents for missing/invalid `meta_fields`. " +
    'Per-doc meta_fields are what Lorebook tier filters query against; this command catches docs ' +
    "that aren't tagged correctly. Exit code 0 if clean, 1 if any issues found.",
})
export class AuditCommand extends CommandRunner {
  constructor(private readonly audit: AuditUseCase) {
    super();
  }

  async run(_passed: string[], options: AuditOptions): Promise<void> {
    let report: AuditReport;
    try {
      report = await this.audit.execute();
    } catch (err) {
      if (err instanceof AuditNoManifestError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }

    if (options.json) {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(report, null, 2));
    } else {
      // eslint-disable-next-line no-console
      console.log(formatHuman(report));
    }
    process.exit(report.issues.length === 0 ? 0 : 1);
  }

  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable view.' })
  parseJson(): boolean {
    return true;
  }
}

function formatHuman(r: AuditReport): string {
  const lines: string[] = [
    `dataset    ${r.datasetName} (id=${r.datasetId})`,
    `product    ${r.productSlug}`,
    `documents  ${r.totalDocs}`,
    '',
  ];
  if (r.issues.length === 0) {
    lines.push('✓ No issues found.');
    return lines.join('\n');
  }
  lines.push(`✗ ${r.issues.length} issue(s):`);
  for (const i of r.issues) {
    lines.push(`  [${i.kind}]  ${i.docName}`);
    lines.push(`    ${i.detail}`);
    lines.push(`    id: ${i.docId}`);
  }
  return lines.join('\n');
}
