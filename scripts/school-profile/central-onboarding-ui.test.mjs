import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile('src/pages/Register.tsx', 'utf8');
const plan = await readFile('src/lib/ownerSetupPlan.ts', 'utf8');
const accountStart = source.indexOf('{/* Account Information */}');
const schoolStart = source.indexOf('{/* School Information (Individual) */}');
assert.ok(accountStart >= 0 && schoolStart > accountStart, 'account onboarding source section exists');
const account = source.slice(accountStart, schoolStart);

assert.match(source, /if \(!centralMode\) window\.location\.replace\('\/api\/auth\/ieosuia\/start\?screen_hint=signup'\)/, 'direct registration starts Central Auth');
assert.match(source, /readOnly=\{centralMode\}/, 'Central email is provider-controlled');
assert.match(source, /Verified by IEOSUIA Auth\. To use another address, restart signup with that identity\./, 'Central email ownership is explained');
assert.match(account, /Phone Number \*/, 'Academixy still collects a phone number after Central verification');
assert.doesNotMatch(account, /\{!centralMode && <div>\s*<label[^]*?Phone Number \*/, 'Central onboarding does not hide the required phone field');
assert.match(account, /\{!centralMode && <div>\s*<label[^]*?Password \*/, 'Only local registration can ask for a password');
assert.match(account, /\{!centralMode && <div>\s*<label[^]*?Confirm Password \*/, 'Only local registration can ask for password confirmation');
for (const text of ['School Type *', 'School Name *', 'School Registration Number', 'Province *', 'School Phone *', 'Principal Name *', 'Expected Students *']) {
  assert.ok(source.includes(text), `Academixy school onboarding retains ${text}`);
}
for (const text of ['Choose your setup plan','Owner setup checklist']) {
  assert.ok(source.includes(text), `Academixy owner setup planning retains ${text}`);
}
for (const text of ['Roles and permissions','Approval rules']) assert.ok(plan.includes(text), `Owner setup catalog retains ${text}`);
assert.match(source, /setup_areas: formData\.setupAreas/, 'The selected setup plan is included in registration');
assert.match(source, /does not grant hidden platform or developer access/, 'Setup choices are separated from privileged roles');

console.log('central onboarding UI contract: PASS');
