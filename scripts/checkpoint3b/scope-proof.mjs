import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import ts from 'typescript';

const run = resolve(process.argv[2] ?? '');
assert.match(run.replaceAll('\\', '/'), /\/academixy\/storage\/checkpoints\/\d{8}T\d{6}Z$/);
const files = [
  'src/lib/api.ts', 'src/pages/AccountingLedger.tsx', 'src/pages/FeeStructures.tsx',
  'src/pages/Invoices.tsx', 'src/pages/Payments.tsx', 'src/pages/Payroll.tsx',
  'src/pages/BulkMessaging.tsx', 'src/pages/Templates.tsx', 'src/pages/NotificationLogs.tsx',
  'src/pages/Communications/Campaigns.tsx', 'src/pages/Communications/Contacts.tsx',
  'src/pages/Communications/Credits.tsx', 'src/pages/Communications/FileUpload.tsx',
  'src/components/transportation/AdminPayrollDashboard.tsx',
];
const printer = ts.createPrinter({ removeComments: true });
function requestFingerprints(source) {
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.Preserve } }).outputText;
  const sf = ts.createSourceFile('scope.jsx', js, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const hashes = [];
  function visit(node) {
    if (ts.isCallExpression(node) && /^(?:api\.|this\.request$|fetch$)/.test(node.expression.getText(sf))) {
      const call = printer.printNode(ts.EmitHint.Expression, node, sf);
      hashes.push(createHash('sha256').update(call).digest('hex'));
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return hashes;
}
const results = [];
for (const file of files) {
  const original = await readFile(resolve(run, 'original-source', file), 'utf8');
  const current = await readFile(resolve(file), 'utf8');
  const before = requestFingerprints(original), after = requestFingerprints(current);
  results.push({ file, request_calls: before.length, matched: JSON.stringify(before) === JSON.stringify(after), before_sha256: before, after_sha256: after });
}
const passed = results.every(row => row.matched);
await writeFile(resolve(run, 'excluded-business-request-contracts.json'), JSON.stringify({
  passed, scope: 'Static fingerprint of network call syntax after TypeScript erasure; no code executed and no business correctness or runtime provider acceptance implied', results,
}, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ passed, files: results.length, request_calls: results.reduce((sum, row) => sum + row.request_calls, 0), changed: results.filter(row => !row.matched).map(row => row.file) }));
assert.equal(passed, true);
