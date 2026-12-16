import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REPORT_OPTIONS } from '../packages/core/src/sanitise/index.ts';

// Lives here, not in packages/core: core has no Node types. Dropdowns prefill only on exact labels.
describe('Report a problem ↔ bug_report.yml', () => {
  it('every sanitiser option label is an option of the matching form field', () => {
    const yml = readFileSync(
      new URL('../.github/ISSUE_TEMPLATE/bug_report.yml', import.meta.url),
      'utf8',
    );
    for (const [id, labels] of Object.entries(REPORT_OPTIONS)) {
      expect(yml, id).toContain(`id: ${id}\n`);
      for (const label of labels) expect(yml, `${id}: ${label}`).toContain(`        - ${label}\n`);
    }
  });
});
