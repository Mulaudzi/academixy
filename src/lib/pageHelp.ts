export type PageHelp={title:string;summary:string;steps:string[];tutorialKey?:string};

const entries:{match:RegExp;help:PageHelp}[]=[
 {match:/\/dashboard$/,help:{title:'Dashboard help',summary:'Figures come from records your role is allowed to see.',steps:['Select the correct school if you have access to more than one.','Open a figure to review its underlying records.','Use Quick actions for common work.'],tutorialKey:'getting-started'}},
 {match:/\/admissions/,help:{title:'Admissions help',summary:'Review applications before turning them into permanent learner records.',steps:['Confirm applicant details.','Check for an existing learner before accepting.','Assign the resulting learner to a class and connect guardians.'],tutorialKey:'admissions'}},
 {match:/\/attendance/,help:{title:'Attendance help',summary:'Record attendance for the correct date and class.',steps:['Confirm date and class.','Mark each learner once.','Review absences and late arrivals before saving.'],tutorialKey:'attendance'}},
 {match:/\/(grades|exams)/,help:{title:'Grades and results help',summary:'Every mark must belong to the correct learner, subject and assessment.',steps:['Create the assessment context first.','Enter marks once and review totals.','Publish only reviewed results.'],tutorialKey:'grades'}},
 {match:/people-import/,help:{title:'People import help',summary:'Use reviewed Excel or CSV files to reduce repetitive typing.',steps:['Download the supported template.','Complete only supported columns.','Validate the complete workbook, review errors, then commit once.'],tutorialKey:'people-import'}},
 {match:/settings/,help:{title:'Settings and branding help',summary:'Manage your own account or, if authorized, the school profile and branding.',steps:['Use Account for personal details and profile photo.','Use School to place a logo and colours.','Use Users to add accounts with the least necessary role.'],tutorialKey:'school-branding'}},
 {match:/\/(students|teachers|parents|staff|classes)/,help:{title:'People and classes help',summary:'Keep one authoritative record and connect related records instead of duplicating details.',steps:['Search before adding a record.','Use Add inside a dropdown when a related record is missing.','Use import for larger reviewed datasets.'],tutorialKey:'user-management'}},
 {match:/communications|templates|bulk-messaging/,help:{title:'Communications help',summary:'Review recipients, placeholders and provider availability before sending.',steps:['Organise contacts into clear groups.','Preview placeholder values.','Test with a small authorized group before wider delivery.'],tutorialKey:'communications'}},
 {match:/library/,help:{title:'Library help',summary:'Keep resource availability aligned with every issue and return.',steps:['Create an accurate resource record.','Select the correct borrower.','Record returns promptly and review overdue items.'],tutorialKey:'library'}},
];
const fallback:PageHelp={title:'Help for this page',summary:'Use the page heading and actions to work with records available to your role.',steps:['Read the field hints before entering data.','Review required fields before saving.','If an action is unavailable, confirm your role and school selection.'],tutorialKey:'getting-started'};
export const helpForPath=(path:string)=>entries.find(entry=>entry.match.test(path))?.help??fallback;

const specific:Record<string,string>={
 email:'Use a valid, unique email address that the person can access.',phone:'Include the country code where possible, for example +27.',status:'Status controls the record lifecycle; it does not grant permissions.',class_id:'Choose the class that owns this record. Add the class first if it is missing.',student_id:'Search for the correct learner; do not create a duplicate.',teacher_id:'Choose the responsible teacher or add their record first.',parent_id:'Choose the connected guardian record.',subject_id:'Choose the subject that gives this record academic context.',exam_id:'Choose the assessment before entering marks.',marks_obtained:'Enter the achieved mark, not a percentage unless the assessment total is 100.',date:'Confirm the school date and timezone before saving.',school_type:'School type personalizes terminology and workflows; it never grants permissions.',role:'Use the least privileged role the person needs.',password:'Use a unique password and never place passwords in import files.',description:'Give enough context for another authorized user to understand the record.',title:'Use a short, recognizable title.',
};
export function fieldHint(field:{key:string;label:string;type?:string;required?:boolean;reference?:string}){
 if(specific[field.key])return specific[field.key];
 if(field.reference)return `Choose an existing ${field.label.toLowerCase()} record. Use Add new when the correct record is missing.`;
 if(field.type==='date')return `Choose the correct ${field.label.toLowerCase()} using the school calendar.`;
 if(field.type==='textarea')return `Add clear ${field.label.toLowerCase()} without including unnecessary private information.`;
 return `${field.required?'Required. ':''}Enter the ${field.label.toLowerCase()} exactly as it should appear in school records.`;
}
export function labelHint(label:string){
 const key=label.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
 return specific[key]??`Enter ${label.toLowerCase()} as it should appear in the authoritative school record. Review it before saving.`;
}
