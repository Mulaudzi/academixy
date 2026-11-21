import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(path,'utf8');
const sha=value=>createHash('sha256').update(value).digest('hex');
const manifest=JSON.parse(await read('api/database/canonical-manifest.json'));
const predecessor=JSON.parse(await read('api/database/canonical-pre-contact-sync-manifest.json'));
assert.equal(predecessor.migrations.length,18,'contact sync predecessor must pin eighteen migrations');
assert.deepEqual(manifest.migrations.slice(0,18),predecessor.migrations,'pinned predecessor history changed');
const entry=manifest.migrations.find(item=>item.version==='20261121_contact_sync');
assert.ok(entry,'contact sync migration is missing');
assert.equal(sha(await read(`api/database/${entry.file}`)),entry.sha256,'contact sync migration hash mismatch');
for(const[file,digest]of Object.entries(entry.dependencies))assert.equal(sha(await read(`api/database/${file}`)),digest,`${file} hash mismatch`);

const migration=await read(`api/database/${entry.file}`);
const service=await read('api/services/ContactSyncService.php');
const controller=await read('api/controllers/ContactController.php');
const page=await read('src/pages/Communications/Contacts.tsx');
assert.match(migration,/source_type ENUM\('student','parent','teacher','staff','driver','manual','external'\)/);
assert.match(migration,/MODIFY phone VARCHAR\(50\) NULL/);
assert.match(migration,/source_active BOOLEAN NOT NULL DEFAULT TRUE/);
assert.match(migration,/UNIQUE KEY uq_contacts_source\(school_id,source_type,source_id\)/);
assert.match(service,/ATTR_DRIVER_NAME[\s\S]{0,100}' FOR UPDATE'/);
assert.match(service,/WHERE school_id=\? AND source_type=\? AND source_id=\?/);
assert.match(service,/WHERE id=\? AND school_id=\?/);
assert.match(service,/syncSourceRecord/);
assert.match(service,/setSourceActive/);
assert.match(service,/ContactFieldValidator::validate/,'automated contact synchronization must use the shared field validator');
assert.doesNotMatch(service,/SET[\s\S]{0,180}is_opted_out/,'identity sync must preserve communication consent');

for(const file of ['StudentController.php','TeacherController.php','ParentController.php','StaffController.php','DriverController.php','PeopleImportController.php']){
  const source=await read(`api/controllers/${file}`);
  assert.match(source,/ContactSyncService/ ,`${file} does not synchronize contacts`);
}
const admission=await read('api/controllers/AdmissionController.php');
assert.match(admission,/ContactSyncService/,'enrollment does not synchronize the new student contact');
assert.match(admission,/->sync\([\s\S]{0,240}'student'[\s\S]{0,160}\['first_name'=>\$admission\['first_name'\]/,'enrollment contact does not use the authoritative student identity');
for(const file of ['StudentController.php','TeacherController.php','ParentController.php','StaffController.php','DriverController.php'])assert.match(await read(`api/controllers/${file}`),/syncSourceRecord|setSourceActive/,`${file} does not synchronize update or archive lifecycle`);
for(const file of ['StudentController.php','TeacherController.php','ParentController.php','StaffController.php']){
  const source=await read(`api/controllers/${file}`);
  assert.ok([...source.matchAll(/\$ownsTransaction = !\$this->db->inTransaction\(\);/g)].length>=2,`${file} must share request transactions for update and archive`);
}
assert.match(controller,/\$this->actor = ModuleScope::current\(\)/);
assert.match(controller,/private function schoolId\(\): int/);
assert.doesNotMatch(controller,/\$data\['school_id'\]/,'contact mutations must not trust body tenancy');
assert.match(controller,/DELETE FROM [\s\S]{0,100}WHERE id = \? AND school_id = \?/);
assert.match(controller,/UPDATE contacts[\s\S]{0,160}WHERE id = \? AND school_id = \?/);
assert.match(controller,/\$this->groups_table[\s\S]{0,100}cg\.school_id = c\.school_id/);
assert.match(controller,/\$params\['school_id'\] = \$this->schoolId\(\)/);
assert.match(controller,/Linked contacts must be edited from their person profile/);
assert.match(controller,/Linked contacts cannot be deleted/);
assert.match(page,/api\.put\(`\/contacts\/\$\{editingId\}`/);
assert.match(page,/Filter contacts by type/);
assert.match(page,/Edit from person profile/);
assert.match(controller,/c\.source_active = TRUE/);
const staff=await read('api/controllers/StaffController.php');
assert.doesNotMatch(staff,/DELETE FROM staff WHERE id = \?/,'staff lifecycle must archive rather than hard-delete');
assert.doesNotMatch(staff,/WHERE st\.id = \?"/,'staff reads must not use a bare row id');
console.log('contact synchronization source contract: PASS');
