import type { SchoolImportResource } from '@/lib/structuredSchoolDocument';

export const requiredImportFields: Record<SchoolImportResource, string[]> = {
  students:['first_name','last_name'], teachers:['first_name','last_name'], parents:['first_name','last_name'],
  staff:['first_name','last_name'], classes:['name','grade'], subjects:['name'],
  drivers:['first_name','last_name','email','license_number','license_expiry_date','emergency_contact_name','emergency_contact_phone'],
  admissions:['first_name','last_name','date_of_birth','grade_applying','parent_name','parent_phone'],
};

const aliases: Record<string, string[]> = {
  first_name:['given name','given names','forename','first names'],
  last_name:['surname','family name'], date_of_birth:['dob','birth date'], email:['email address','e-mail','work email'],
  class_code:['assigned class code','course code','grade class code'], teacher_code:['class teacher code','lecturer code'],
  parent_code:['guardian code','caregiver code'], student_code:['learner code','pupil code'], relationship:['guardian relationship'],
  phone:['phone number','mobile','cellphone','contact number'], grade:['grade level','year level','class year'],
  license_number:['licence number','drivers license number'], license_expiry_date:['licence expiry','license expiry'],
  code:['subject code','module code'], name:['class name','course name','subject name','module name'],
  grade_applying:['grade applied for','grade applying for'], parent_name:['guardian name'], parent_email:['guardian email'],
  parent_phone:['guardian phone'], academic_year:['school year'], is_elective:['elective'],
};

const normal = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g,' ').trim();

export const privateColumn=(name:string)=>/\b(password|passcode|secret|pin|otp|access token|api key|one time code|temporary password)\b/i.test(normal(name));

// Work with header names and counts locally. Never pass a row or an identifier to an AI provider.
const relationships:Partial<Record<SchoolImportResource,Record<string,string>>>={
  students:{class_code:'class',parent_code:'guardian'},
  parents:{student_code:'learner'},classes:{teacher_code:'teacher'},
};
export function importAdvice(resource:SchoolImportResource, fields:string[], rows?:Record<string,string>[]) {
  const notes:string[]=[];
  const missing=requiredImportFields[resource].filter(field=>!fields.includes(field));
  if(!rows&&missing.length)notes.push('Complete '+missing.map(key=>key.replace(/_/g,' ')).join(', ')+' in the review table or match the columns below.');
  if(rows){
    const incomplete=rows.filter(row=>requiredImportFields[resource].some(field=>!row[field]?.trim())).length;
    if(incomplete)notes.push(incomplete+' '+(incomplete===1?'row needs':'rows need')+' required values. Fill in the fields marked *.');
  }
  for(const [key,who] of Object.entries(relationships[resource]??{})){
    if(!fields.includes(key))notes.push('No '+who+' code selected. You can add this column now or link the '+who+' later.');
    else if(rows){
      const count=rows.filter(row=>!row[key]?.trim()).length;
      if(count)notes.push(count+' '+(count===1?'row has':'rows have')+' no '+who+' code. Only verified codes create links.');
    }
  }
  return notes;
}

export function matchImportHeaders(headers: string[], fields: readonly string[]) {
  const suggested = headers.map(header => {
    if (privateColumn(header)) return '';
    const key = normal(header);
    const matches = fields.filter(field => normal(field)===key || aliases[field]?.map(normal).includes(key));
    return matches.length===1 ? matches[0] : '';
  });
  return suggested.map(field => suggested.filter(value => value === field).length===1 ? field : '');
}

export function readImportCsv(input: string) {
  const text = input.replace(/^\uFEFF/,'');
  const result: string[][] = [];
  let row: string[] = [], value = '', quoted = false, closed = false;
  function cell() {
    row.push(value);
    value='';
    closed=false;
  }
  function endRow() {
    cell();
    if (row.some(entry => entry.trim())) result.push(row);
    if (result.length>201 || row.length>60) throw Error('Use up to 200 records and 60 columns at a time.');
    row=[];
  }
  for(let index=0; index<text.length; index++){
    const char=text[index];
    if(quoted){
      if(char==='"' && text[index+1]==='"'){value+='"';index++;}
      else if(char==='"'){quoted=false;closed=true;}
      else value+=char;
    }else if(char===',') cell();
    else if(char==='\r' || char==='\n'){
      if(char==='\r' && text[index+1]==='\n') index++;
      endRow();
    }else if(char==='"' && !value && !closed) quoted=true;
    else if(closed || char==='"' || char==='\0') throw Error('The CSV contains a malformed cell. Export it again and retry.');
    else value+=char;
  }
  if(quoted) throw Error('The CSV has an unclosed quote.');
  if(row.length || value || closed) endRow();
  return result;
}

export function writeReviewedCsv(headers: readonly string[], records: Record<string,string>[]) {
  const cell=(value:string) => '"' + value.replace(/"/g,'""') + '"';
  return [headers.map(cell),...records.map(record=>headers.map(key=>cell(record[key]??'')))].map(row=>row.join(',')).join('\r\n')+'\r\n';
}

export function duplicateRows(rows: Record<string,string>[], resource: SchoolImportResource) {
  const found=new Map<string,number>();
  const duplicates=new Set<number>();
  rows.forEach((row,index) => {
    const keys = [
      row.email?.trim() ? 'email:'+row.email.trim().toLowerCase() : '',
      Object.values(row).some(value=>value.trim()) ? 'row:'+JSON.stringify(Object.values(row).map(value=>value.trim().toLowerCase())) : '',
      resource==='drivers' && row.license_number?.trim() ? 'licence:'+row.license_number.trim().toLowerCase() : '',
      resource==='classes' && row.name?.trim() && row.grade?.trim() ? 'class:'+JSON.stringify([normal(row.name),normal(row.grade)]) : '',
      resource==='subjects' && row.code?.trim() ? 'code:'+normal(row.code) : '',
      resource==='subjects' && row.name?.trim() ? 'subject:'+normal(row.name) : '',
    ].filter(Boolean);
    keys.forEach(key => {
      const previous=found.get(key);
      if(previous === undefined) found.set(key,index);
      else {duplicates.add(previous);duplicates.add(index);}
    });
  });
  return duplicates;
}

