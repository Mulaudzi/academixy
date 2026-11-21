import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const read = path => readFile(path,'utf8');
const manifest=JSON.parse(await read('api/database/canonical-manifest.json'));
const predecessor=JSON.parse(await read('api/database/canonical-pre-school-profile-manifest.json'));
if(predecessor.migrations.length!==15) throw Error('Expected fifteen predecessor migrations');
if(JSON.stringify(manifest.migrations.slice(0,15))!==JSON.stringify(predecessor.migrations)) throw Error('Predecessor history changed');
const entry=manifest.migrations.find(item=>item.version==='20261121_school_profiles');
if(!entry) throw Error('School profile migration is missing from canonical history');
for(const [file,expected] of [[entry.file,entry.sha256],...Object.entries(entry.dependencies)]){
  const actual=createHash('sha256').update(await read(`api/database/${file}`)).digest('hex');
  if(actual!==expected) throw Error(`${file} hash mismatch`);
}
const registration=await read('api/controllers/RegistrationController.php');
const auth=await read('api/controllers/AuthController.php');
const settings=await read('api/controllers/CoreSettingsController.php');
const ui=await read('src/pages/Register.tsx');
for(const [name,source,parts] of [
  ['registration',registration,['RegistrationValidator::validate','school_type']],
  ['auth',auth,['s.school_type',"SELECT s.id,s.name,s.school_type"]],
  ['settings',settings,['RegistrationValidator::SCHOOL_TYPES',"'school_type'"]],
  ['ui',ui,['schoolTypeLabels','school_type: formData.schoolType']],
]) for(const part of parts) if(!source.includes(part)) throw Error(`${name} is missing ${part}`);
console.log('school profile source contract: PASS');
