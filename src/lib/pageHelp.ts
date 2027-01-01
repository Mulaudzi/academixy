import type {UserRole} from '@/contexts/AuthContext';

import {operationsTutorials} from './workflowTutorials';

export type PageHelp={title:string;summary:string;steps:string[];tutorialKey?:string};

const entries:{match:RegExp;help:PageHelp}[]=[
 {match:/\/dashboard\/assignments$/,help:{title:'Assignments',summary:'Keep assignment instructions and submissions in one place.',steps:['Check the class, subject and due date.','Open the assignment to review instructions or submissions.','Confirm the learner before recording feedback.'],tutorialKey:'assignment-workflow'}},
 {match:/\/dashboard\/(subjects|timetable)$/,help:{title:'Academic setup',summary:'The timetable relies on the right class, subject and teacher records.',steps:['Choose the relevant academic year and class.','Check for a room or teacher conflict before saving a slot.'],tutorialKey:'academic-setup'}},
 {match:/\/dashboard\/opportunities$/,help:{title:'Opportunities',summary:'Published opportunities follow the application dates and audience roles.',steps:['Keep unfinished listings in draft.','Check eligibility, dates and the application link before publishing.','Archive retired listings. Archiving is permanent.'],tutorialKey:'publish-opportunities'}},
 {match:/\/dashboard\/events$/,help:{title:'Events',summary:'Use the school calendar to check dates, location and event details.',steps:['Confirm the date and time before making arrangements.','If you manage events, update the existing record when plans change.'],tutorialKey:'school-events'}},
 {match:/\/dashboard\/(transport|drivers)(\/|$)/,help:{title:'Transport and drivers',summary:'Check the details of routes, assignments and driver records.',steps:['Confirm the route or driver before opening a record.','Report any change in pickup details or assignments to the school.'],tutorialKey:'transport-workflow'}},
 {match:/\/dashboard\/(health|discipline)$/,help:{title:'Sensitive learner records',summary:'Keep health and discipline information in its designated record.',steps:['Verify the learner and the date.','Record only the information needed for school follow-up.'],tutorialKey:'wellbeing-records'}},
 {match:/\/dashboard\/(reports|analytics)$/,help:{title:'Reports and analytics',summary:'The school and filters determine which records contribute to totals.',steps:['Review the date range and filters.','Compare an unexpected result with the underlying records.'],tutorialKey:'reporting'}},
 {match:/\/dashboard\/templates$/,help:{title:'Message templates',summary:'Prepare reusable text for SMS or email.',steps:['Use a subject for email and check the selected channel.','Insert placeholders from the supported list.','Save the template. This does not send a message.'],tutorialKey:'message-drafts'}},
 {match:/\/dashboard\/bulk-messaging$/,help:{title:'Bulk messaging',summary:'Prepare a draft and review the recipients before delivery.',steps:['Check the exact recipients and channel.','Preview how placeholders resolve.','If the page shows draft-only mode, delivery is unavailable.'],tutorialKey:'message-drafts'}},
 {match:/\/dashboard\/notification-logs$/,help:{title:'Delivery logs',summary:'Review the recorded outcomes of delivery attempts.',steps:['Filter by channel and status.','Check a failed record for its available details.','A saved template or draft does not create a delivery record.'],tutorialKey:'message-drafts'}},
 {match:/\/dashboard\/(tasks|notifications)$/,help:{title:'Tasks and notices',summary:'Tasks track work. Notifications tell you about updates.',steps:['Check the assignee, status and due date on a task.','Read a notice before marking it read.'],tutorialKey:'tasks-and-notices'}},
 {match:/\/dashboard\/alumni$/,help:{title:'Alumni records',summary:'Store reporting information about former learners.',steps:['Search before adding an alumnus.','Verify the graduation year and current contact details.'],tutorialKey:'alumni-directory'}},
 {match:/\/dashboard$/,help:{title:'Dashboard help',summary:'Figures come from records your role is allowed to see.',steps:['Select the correct school if you have access to more than one.','Open a figure to review its underlying records.','Use Quick actions for common work.'],tutorialKey:'getting-started'}},
 {match:/\/admissions/,help:{title:'Admissions help',summary:'Review applications before turning them into permanent learner records.',steps:['Confirm applicant details.','Check for an existing learner before accepting.','Assign the resulting learner to a class and connect guardians.'],tutorialKey:'admissions'}},
 {match:/\/attendance/,help:{title:'Attendance help',summary:'Record attendance for the correct date and class.',steps:['Confirm date and class.','Mark each learner once.','Review absences and late arrivals before saving.'],tutorialKey:'attendance'}},
 {match:/\/(grades|exams)/,help:{title:'Grades and results help',summary:'Every mark must belong to the correct learner, subject and assessment.',steps:['Create the assessment context first.','Enter marks once and review totals.','Publish only reviewed results.'],tutorialKey:'grades'}},
 {match:/people-import/,help:{title:'People import help',summary:'Use reviewed Excel or CSV files to reduce repetitive typing.',steps:['Download the supported template.','Complete only supported columns.','Validate the complete workbook, review errors, then commit once.'],tutorialKey:'people-import'}},
 {match:/settings/,help:{title:'Settings and branding help',summary:'Manage your own account or, if authorized, the school profile and branding.',steps:['Use Account for personal details and profile photo.','Use School to place a logo and colours.','Use Users to add accounts with the least necessary role.'],tutorialKey:'school-branding'}},
 {match:/\/(students|teachers|parents|staff|classes)/,help:{title:'People and classes help',summary:'Keep one authoritative record and connect related records instead of duplicating details.',steps:['Search before adding a record.','Use Add inside a dropdown when a related record is missing.','Use import for larger reviewed datasets.'],tutorialKey:'user-management'}},
 {match:/library/,help:{title:'Library help',summary:'Keep resource availability aligned with every issue and return.',steps:['Create an accurate resource record.','Select the correct borrower.','Record returns promptly and review overdue items.'],tutorialKey:'library'}},
 {match:/^\/communications(?:\/|$)/,help:{title:'Communications help',summary:'Prepare school communications and check feature availability.',steps:['Use contacts and groups available to your school.','Preview recipients and placeholder values.','Check delivery status before attempting an external send.'],tutorialKey:'communications'}},
];
const fallback:PageHelp={title:'Help for this page',summary:'Use the page heading and actions to work with records available to your role.',steps:['Read the field hints before entering data.','Review required fields before saving.','If an action is unavailable, confirm your role and school selection.'],tutorialKey:'getting-started'};
export function helpForPath(path:string, role?:UserRole, search=''):PageHelp {
 const guide=role && operationsTutorials.find(item=>item.roles.includes(role) && item.steps[0]?.path===path);
 if(guide)return {title:guide.title,summary:guide.description,steps:guide.steps[0].content.split(/(?<=\.) /),tutorialKey:guide.key};
 const tab = new URLSearchParams(search).get('tab');
 const leadership = role && ['developer','owner','master','admin'].includes(role);
 if(path==='/dashboard/settings' && leadership && ['users','roles','security'].includes(tab??'')){
   return {title:'Users, roles and security',summary:'Manage access for the selected school.',steps:['Confirm the user and school before changing access.','Use the narrowest role and scope needed.','Review the role or security settings before saving.'],tutorialKey:'roles-security'};
 }
 if(path==='/dashboard/settings' && (!leadership || tab==='account' || tab===null)){
   return {title:'Your account',summary:'Manage your own profile and preferences.',steps:['Use Account for your profile details and photo.','Sign in and manage your credentials through IEOSUIA.'],tutorialKey:'getting-started'};
 }
 if(path==='/dashboard/opportunities' && !leadership){
   return {title:'Available opportunities',summary:'See listings published for your role while applications are open.',steps:['Read the eligibility and closing date.','Use Apply / View details when the listing includes an application link.'],tutorialKey:role==='student'?'student-quick-start':undefined};
 }
 if(role==='driver' && /^\/dashboard\/(transport|driver-profile)$/.test(path)){
   return {title:'Driver workspace',summary:'Review the routes and profile details assigned to you.',steps:['Check your transport assignments.','Open your own profile when you need to review documents.'],tutorialKey:'driver-guide'};
 }
 if((role==='student'||role==='parent') && /^\/dashboard\/(timetable|assignments|attendance|grades)$/.test(path)){
   return {title:role==='parent'?'Your child’s school records':'Your school records',summary:'View the academic records your school has made available to you.',steps:['Check the class, reporting period or date before reviewing a record.','Contact the school if a detail looks wrong or a record appears missing.'],tutorialKey:role==='parent'?'family-guide':path.endsWith('/timetable')?'student-day':'student-quick-start'};
 }
 return entries.find(entry=>entry.match.test(path))?.help??fallback;
}

const specific:Record<string,string>={
 audience_roles:'Select the roles that should see this published opportunity. Only the chosen roles can see it during its application window.',
 opens_at:'Leave blank to open when published, or choose the first day people may apply.',
 closes_at:'Leave blank for no deadline. Otherwise, applications stay open through the end of the selected day.',
 application_url:'Use the complete http or https link. Open it first to verify that it leads to the intended application.',
 eligibility:'List who may apply and any documents or prerequisites they need.',
 max_marks:'Use the assessment’s total available marks. Check it before entering results.',
 academic_year:'Choose the year this class, timetable or assessment belongs to.',
 due_date:'Choose the school-calendar date by which the assignment or task should be complete.',
 session_timeout:'Use minutes. Shorter sessions require users to sign in again more often.',
 maximum_session_age_minutes:'Use minutes. Shorter sessions require users to sign in again more often.',
 minimum_new_password_length:'This setting applies to new passwords where the school’s password policy is used.',
 subject_code:'Use a stable code that distinguishes this subject in lists and imports.',
 school_registration_number:'Enter the official registration number if your school has one. Leave it blank when it is unavailable.',
 logo:'Use an approved PNG, JPEG or WebP. Check that the logo is readable in the preview before saving.',
 message_body:'Use the placeholder buttons for recipient details. Preview the resolved text before using the template.',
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
 return specific[key];
}

export function focusedFieldHint(field:{key:string;label:string;reference?:string}) {
 return specific[field.key] ?? (field.reference ? fieldHint(field) : undefined);
}
