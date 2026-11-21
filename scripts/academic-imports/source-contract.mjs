import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const read=path=>readFile(path,'utf8');
const current=JSON.parse(await read('api/database/canonical-manifest.json'));
const predecessor=JSON.parse(await read('api/database/canonical-pre-academic-import-manifest.json'));
if(predecessor.migrations.length!==17)throw Error('Expected seventeen pinned predecessor migrations');
if(JSON.stringify(current.migrations.slice(0,17))!==JSON.stringify(predecessor.migrations))throw Error('Academic import predecessor history changed');
const entry=current.migrations.find(item=>item.version==='20261121_academic_imports');
if(!entry)throw Error('Academic import migration is missing');
for(const[file,expected]of[[entry.file,entry.sha256],...Object.entries(entry.dependencies)]){
  const actual=createHash('sha256').update(await read(`api/database/${file}`)).digest('hex');
  if(actual!==expected)throw Error(`${file} hash mismatch`);
}
const controller=await read('api/controllers/PeopleImportController.php');
const rbac=await read('api/middleware/RBACMiddleware.php');
const dialog=await read('src/components/core/BulkImportDialog.tsx');
const workbook=await read('src/pages/PeopleWorkbookImport.tsx');
const structuredDocument=await read('src/lib/structuredSchoolDocument.ts');
const pdfText=await read('src/lib/pdfText.ts');
const apiBoundary=await read('api/index.php');
for(const resource of ['classes','subjects','admissions']){
  if(!controller.includes(`'${resource}'=>`))throw Error(`${resource} import spec is missing`);
}
for(const event of ['class.created','subject.created','admission.created'])if(!controller.includes(`'${event}'`))throw Error(`${event} domain event is missing`);
for(const permission of ['classes.create','subjects.create','admissions.create'])if(!rbac.includes(`'${permission}'`))throw Error(`${permission} is missing`);
for(const resource of ['classes','subjects','admissions'])if(!apiBoundary.includes(resource))throw Error(`${resource} commit is missing from the idempotency boundary`);
for(const page of ['Classes','Subjects','Admissions'])if(!(await read(`src/pages/${page}.tsx`)).includes('importable'))throw Error(`${page} import action is missing`);
if(!(await read('src/pages/Classes.tsx')).includes('"importKey": "teacher_code"'))throw Error('Class teacher stable-code import mapping is missing');
for(const resource of ['classes','subjects','admissions'])if(!structuredDocument.includes(`'${resource}'`))throw Error(`${resource} multi-sheet workbook support is missing`);
if(!workbook.includes('system never guesses links between new rows'))throw Error('Workbook reference boundary is not explained');
for(const guard of ['new RegExp(`BEGIN','more than one ${resource} section','No supported Academixy CSV sections'])if(!structuredDocument.includes(guard))throw Error(`Structured PDF parser guard is missing: ${guard}`);
for(const guard of ['image-only or scanned PDF','OCR is not enabled','previewSections(sections)'])if(!(`${workbook}\n${pdfText}`).includes(guard))throw Error(`Reviewed PDF intake guard is missing: ${guard}`);
for(const guard of ['date_of_birth cannot be in the future','changed after preview','OUTCOME_UNKNOWN','The import creates only the reviewed records'])if(!(`${controller}\n${dialog}`).includes(guard))throw Error(`Academic import guard is missing: ${guard}`);
console.log('academic import source contract: PASS');
