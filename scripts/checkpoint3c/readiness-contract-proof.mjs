import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import ts from 'typescript';
const run=resolve(process.argv[2]);assert.match(run.replaceAll('\\','/'),/\/academixy\/storage\/checkpoints\/\d{8}T\d{6}Z$/);
const file='tests/profile_validation.test.ts',printer=ts.createPrinter({removeComments:true});
function cases(source){const sf=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true),out=new Map();function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(sf)==='test'){out.set(printer.printNode(ts.EmitHint.Expression,n.arguments[0],sf),printer.printNode(ts.EmitHint.Expression,n.arguments[1],sf));}ts.forEachChild(n,visit);}visit(sf);return out;}
const before=cases(await readFile(resolve(run,'original-source',file),'utf8')),after=cases(await readFile(file,'utf8'));
assert.deepEqual([...before.keys()],[...after.keys()]);const changed=[...before.keys()].filter(k=>before.get(k)!==after.get(k));assert.equal(changed.length,1);assert.ok(changed[0].includes('No Critical Console Errors on Login Page'));
const body=after.get(changed[0]);assert.match(body,/expect\(errors\)\.toEqual\(\[\]\)/);assert.match(body,/quiet\.wait\(\)/);assert.match(body,/toBeEditable\(\)/);assert.match(body,/toBeEnabled\(\)/);
assert.equal(await readFile('playwright.config.ts','utf8'),await readFile(resolve(run,'original-source/playwright.config.ts'),'utf8'));
const helper=await readFile('tests/utils/readiness.ts','utf8');assert.match(helper,/Date\.now\(\)-lastActivity>=500/);assert.match(helper,/pending:0,quiet:true/);for(const event of ['request','requestfinished','requestfailed'])assert.ok(helper.includes("page.on('"+event+"'"));
const result={passed:true,scope:'Every original literal/dynamic test declaration and all unchanged bodies retained. One readiness wait replaced with public request-event 500ms quiet plus editable/enabled UI; original console assertion and global Playwright configuration unchanged. Three-engine held-real-response tests independently validate pending/quiet semantics.',test_declarations:before.size,changed_test:changed[0],original_console_assertion_preserved:true,timeouts_retries_projects_error_guards_unchanged:true};
await writeFile(resolve(run,'readiness-contract-proof.json'),JSON.stringify(result,null,2),{flag:'wx'});console.log(JSON.stringify(result,null,2));
