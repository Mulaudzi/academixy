export type SchoolDocumentProposal={field:string;label:string;value:string;confidence:'high'|'medium';source:string};

export function schoolDocumentProposals(text:string):SchoolDocumentProposal[]{
  const clean=text.replace(/\s+/g,' ').trim(),lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean),result:SchoolDocumentProposal[]=[];
  const add=(field:string,label:string,value:string|undefined,confidence:SchoolDocumentProposal['confidence'],source:string)=>{if(value&&!result.some(item=>item.field===field))result.push({field,label,value:value.trim(),confidence,source});};
  const labelled=(label:string)=>lines.find(line=>new RegExp(`^${label}\\s*[:\\-]`,'i').test(line))?.replace(new RegExp(`^${label}\\s*[:\\-]\\s*`,'i'),'');
  add('name','School name',labelled('(?:school|institution|college|university) name')??lines.find(line=>/(school|college|university|academy)$/i.test(line)),'medium','Detected institution heading');
  add('registration_number','Registration number',labelled('(?:school )?(?:registration|emis) (?:number|no\\.?)'),'high','Detected labelled registration identifier');
  add('principal_name','Principal / head',labelled('(?:principal|head(?:master|mistress)?|vice chancellor|rector)'),'medium','Detected labelled school leader');
  add('email','Email',labelled('email')??clean.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0],'high','Detected email address');
  add('phone','Phone',labelled('(?:phone|telephone|contact number)')??clean.match(/(?:\+27|0)[1-8][0-9 ()-]{7,14}/)?.[0],'medium','Detected contact number');
  add('website','Website',labelled('website')??clean.match(/https?:\/\/[^\s,;]+/i)?.[0],'high','Detected website URL');
  add('address','Address',labelled('(?:physical )?address'),'medium','Detected labelled address');add('city','City',labelled('city'),'medium','Detected labelled city');add('province','Province',labelled('province'),'medium','Detected labelled province');add('postal_code','Postal code',labelled('(?:postal|zip) code'),'high','Detected labelled postal code');
  const founded=labelled('(?:year )?founded|established')?.match(/\b(1[6-9]\d{2}|20\d{2})\b/)?.[0];add('year_founded','Year founded',founded,'medium','Detected founding year');
  const studentCount=labelled('(?:student|learner) count|(?:number of )?(?:students|learners)')?.match(/\d[\d ,]*/)?.[0]?.replace(/[ ,]/g,'');
  if(studentCount){const count=Number(studentCount),range=count<=100?'1-100':count<=300?'101-300':count<=500?'301-500':count<=1000?'501-1000':'1000+';add('student_count','Approximate student count',range,'medium','Converted detected enrolment to a supported range');}
  const lower=clean.toLowerCase(),schoolType=lower.includes('university')?'university':lower.includes('college')?'college':/(primary|foundation phase)/.test(lower)&&/(high school|secondary)/.test(lower)?'combined':/(high school|secondary)/.test(lower)?'high_school':/(primary|foundation phase)/.test(lower)?'primary':undefined;add('school_type','School type',schoolType,'medium','Inferred from institution terminology');
  return result;
}
