import type { UserRole } from '@/contexts/AuthContext';
import type { Tutorial, TutorialStep } from '@/lib/tutorials';

const leaders: UserRole[] = ['developer', 'owner', 'master', 'admin'];
const educators: UserRole[] = [...leaders, 'teacher'];
const office: UserRole[] = [...leaders, 'staff'];
const campus: UserRole[] = [...office, 'teacher'];
const step = (title: string, path: string, content: string): TutorialStep => ({
  title, path, content, action: 'Open ' + title,
});

const employees: UserRole[] = ['owner', 'admin', 'master', 'teacher', 'staff', 'driver'];
const families: UserRole[] = [...employees, 'parent'];
const members: UserRole[] = [...families, 'student'];

export const operationsTutorials: Tutorial[] = [
  { id: 184, key: 'learner-downloads', category: 'Reporting', title: 'Download results or attendance', description: 'Save one learner’s record in PDF or Excel.', icon: '📘', duration: '1 min', roles: ['student','parent'], steps: [
    step('Choose a learner report', '/dashboard/work-reports', 'Select Academic record or Attendance, then choose the learner. Only records shared with your account are listed. Leave dates empty to see all records, or enter dates and apply filters. Check the learner name before choosing PDF or Excel. Keep the downloaded file private.'),
  ], },
  { id: 42, key: 'work-documents', category: 'My school', title: 'Share employment documents', description: 'Upload a qualification or appointment letter for the school.', icon: '📄', duration: '2 min', roles: employees, steps: [
    step('Share a work document', '/dashboard/work-documents', 'In My work documents select a PDF up to 2 MB. Check the name before selecting Attach PDF. Open it to check every page. To end access to a file you shared, use Withdraw and confirm. The school retains the original.'),
  ]},
  { id: 30, key: 'setup-checklist', category: 'Setup and access', title: 'Finish school setup', description: 'Review incomplete steps and return to each one.', icon: '📘', duration: '2 min', roles: leaders, steps: [
    step('Finish school setup', '/dashboard/school-setup', 'Open School setup. Start with the outstanding essentials. Confirm the school details and term dates, review approvals, then add staff, classes and subjects. Link each teacher and learner to the right class. Use Check progress when you return. Learner sign-in is optional.'),
  ]},
  { id: 31, key: 'staff-invite', category: 'Setup and access', title: 'Create a school user', description: 'Invite a person through their verified IEOSUIA identity.', icon: '📘', duration: '2 min', roles: employees, steps: [
    step('Create a school user', '/dashboard/create-user', 'Open Create user, enter the name and IEOSUIA email, choose a role and review access. Check for an existing membership. Confirm only the matching person. Share the one-time link privately with the intended recipient. Cancel a mistaken invitation before it is accepted.'),
  ]},
  { id: 32, key: 'reporting-lines', category: 'Setup and access', title: 'Set reporting lines and delegate access', description: 'Choose a supervisor, appoint a deputy or check a permission.', icon: '📘', duration: '2 min', roles: employees, steps: [
    step('Set reporting lines and delegate access', '/dashboard/organisation', 'In Organisation & access choose a person. The owner can set titles, a supervisor and acting dates. Check their effective rules before confirming a change. A delegate can adjust only the listed permissions for direct reports within the granted period.'),
  ]},
  { id: 33, key: 'employment-records', category: 'People', title: 'Review employment profiles', description: 'Find a colleague and their reporting line.', icon: '📘', duration: '2 min', roles: employees, steps: [
    step('Review employment profiles', '/dashboard/employment', 'Search Employment profiles by staff name. Check the position and supervisor in the current school. Ask the school owner to correct an appointment. Use this view only for authorised employment work.'),
  ]},
  { id: 34, key: 'work-requests', category: 'My school', title: 'Assign a task or request help', description: 'Send work one step down, ask your supervisor or invite a colleague.', icon: '📘', duration: '2 min', roles: employees, steps: [
    step('Assign a task or request help', '/dashboard/tasks', 'In Tasks choose New task or request. Choose Assign to direct report, Ask supervisor or Invite colleague. Set a deadline and explain the result you need. Use Requests to accept, ask for details or decline with a reason. Use Submit evidence when the work is ready for review.'),
  ]},
  { id: 35, key: 'meeting-planner', category: 'My school', title: 'Schedule a meeting and respond to invitations', description: 'Invite staff, choose the right child for a family meeting and check replies.', icon: '📘', duration: '2 min', roles: members, steps: [
    step('Schedule a meeting and respond to invitations', '/dashboard/meetings', 'Open Meetings and respond to your invitation. To host, choose Schedule meeting if available. Enter the time in South Africa, venue and agenda. Select the guests and verify the child for a family meeting. Keep private notes out of the shared agenda.'),
  ]},
  { id: 36, key: 'school-composer', category: 'Communications', title: 'Prepare a school message', description: 'Check contact choices, preview recipients, and keep SMS and email as drafts.', icon: '📘', duration: '2 min', roles: members, steps: [
    step('Prepare a school message', '/dashboard/communications-centre', 'Use Contact choices to review preferences. When composing a message, choose the channel and recipients. Review the preview for exclusions and duplicates. Confirm only an intended in-app notice. SMS and email stay off even after a separate reviewer approves a draft.'),
  ]},
  { id: 37, key: 'school-credits', category: 'Communications', title: 'Buy SMS and email credits', description: 'Understand the school payer, quote and receipt.', icon: '📘', duration: '2 min', roles: employees, steps: [
    step('Buy SMS and email credits', '/dashboard/communication-credits', 'Open Communication credits. Check the school and verified payer, select the intended use and amount, and review the exact total before confirming. Check status to verify payment. If only Prepare purchase request is available, save a request for the owner. It makes no charge. Credit purchases do not send messages.'),
  ]},
  { id: 38, key: 'work-reports', category: 'Reporting', title: 'Download work reports', description: 'Get a task summary, communication report or class report.', icon: '📘', duration: '2 min', roles: employees, steps: [
    step('Download work reports', '/dashboard/work-reports', 'In Work reports choose an available report and set your filters. For assessment evidence, choose Class and learner reports, select a class and one learner, then choose released work. Check the preview before downloading PDF, Excel or CSV. Keep copies private.'),
  ]},
  { id: 39, key: 'family-planner', category: 'My school', title: 'Use the family planner', description: 'Switch children and find invitations, attendance and released results.', icon: '📘', duration: '2 min', roles: families, steps: [
    step('Use the family planner', '/dashboard/my-family', 'Open Family planner or My family. Select a child, then check the timetable, attendance and upcoming dates. Under Released results choose a term and year for a school report. Change the child before reviewing another learner. Staff who are guardians use this separate family view.'),
  ]},
  { id: 40, key: 'class-books', category: 'My school', title: 'Read a class textbook', description: 'Open and download assigned books.', icon: '📘', duration: '2 min', roles: ['parent'], steps: [
    step('Read a class textbook', '/dashboard/family-books', 'In Class books choose the class and subject, then open a released textbook. Scroll through the pages or use Next page. Use Download to keep a permitted PDF. If a book is missing, ask the teacher whether it has been released.'),
  ]},
  { id: 41, key: 'teacher-marking', category: 'Academics', title: 'Review AI marking suggestions', description: 'Use Lufuno to draft feedback while retaining control of marks.', icon: '📘', duration: '2 min', roles: ['teacher'], steps: [
    step('Review AI marking suggestions', '/dashboard/classes', 'Choose the assigned class, subject and Assessments tab. Enter an anonymous question, response and marking guide when requesting a suggestion. Check the evidence and maximum score, correct uncertain marks and review the feedback. Release results only when they are ready for families.'),
  ]},
];

export const workflowTutorials: Tutorial[] = [
  ...operationsTutorials,
  { id: 26, key: 'guardian-requests', category: 'My school', title: 'Send a guardian request', description: 'Ask about absences, contact details, transport, a school document or another matter.', icon: '✉️', duration: '3 min', roles: ['parent'], steps: [
    step('School Inbox', '/dashboard/school-inbox', 'Open Guardian requests. Choose a linked learner and a request type. If none fits, select Other and describe what you need. Submit the request and use the same page to check the school’s decision.'),
  ]},
  { id: 27, key: 'review-guardian-requests', category: 'Communications', title: 'Review guardian requests', description: 'Review and respond to a request from a linked guardian.', icon: '✉️', duration: '3 min', roles: ['owner', 'admin', 'master'], steps: [
    step('School Inbox', '/dashboard/school-inbox', 'Open Guardian requests and review the learner, request type and details. Choose Approve or Decline and save the review. Give a reason when declining. Approval of a contact update can update school contact details.'),
  ]},
  { id: 28, key: 'school-audit', category: 'Reporting', title: 'View the school audit trail', description: 'Review recorded actions in the selected school.', icon: '📋', duration: '3 min', roles: employees, steps: [
    step('Activity Logs', '/dashboard/activity/full', 'Select the correct school, then open Audit → Activity Logs. Check the action, person, record type and date.'),
  ]},
  { id: 29, key: 'school-billing', category: 'Finance', title: 'Record an invoice or manual payment', description: 'Use the finance tools available in the selected school.', icon: '📋', duration: '4 min', roles: leaders, steps: [
    step('Invoices', '/dashboard/invoices', 'Open Finance → Invoices. Choose the learner, check the amount and due date, then save and reopen the invoice.'),
    step('Payments', '/dashboard/payments', 'Find the correct invoice, record the payment method and amount, then confirm the saved payment and receipt details.'),
  ]},
  { id: 11, key: 'people-directory', category: 'People', title: 'Build your people directory', description: 'Create and connect learners, guardians, teachers and staff.', icon: '👥', duration: '6 min', roles: leaders, steps: [
    step('Learners', '/dashboard/students', 'Search by name or learner number before adding a record. Assign the class and check that the profile opens from the directory.'),
    step('Parents', '/dashboard/parents', 'Find or create the guardian record and link the correct learner. Reuse the same guardian for siblings.'),
    step('Teachers', '/dashboard/teachers', 'Record the staff member once. Add a sign-in separately in Settings → Users if the person needs access.'),
    step('Staff', '/dashboard/staff', 'Confirm the employment details and department before saving. Use People Import when you have a reviewed list.'),
  ]},
  { id: 12, key: 'academic-setup', category: 'Academics', title: 'Set up classes, subjects and timetable', description: 'Create the records that attendance, assessments and lessons depend on.', icon: '🗓️', duration: '7 min', roles: leaders, steps: [
    step('Classes', '/dashboard/classes', 'Choose the academic year and use a distinct name or section for each group. Assign the responsible teacher where applicable.'),
    step('Subjects', '/dashboard/subjects', 'Use stable subject codes so staff can distinguish similarly named subjects and match imports.'),
    step('Timetable', '/dashboard/timetable', 'Create a slot for the right day, class, subject and teacher. Check room and teacher conflicts against the existing schedule before saving.'),
  ]},
  { id: 13, key: 'assignment-workflow', category: 'Academics', title: 'Assign work and review submissions', description: 'Keep due dates, instructions and submissions together.', icon: '📝', duration: '5 min', roles: educators, steps: [
    step('Assignments', '/dashboard/assignments', 'Choose the class, subject and due date. Describe the expected work and how learners should submit it.'),
    step('Assignments', '/dashboard/assignments', 'Review submissions from the assignment record. Confirm you have the right learner before recording feedback or marks.'),
  ]},
  { id: 14, key: 'family-guide', category: 'My school', title: 'Find your child’s school information', description: 'Use the family view for attendance, assignments and results.', icon: '🏠', duration: '4 min', roles: ['parent'], steps: [
    step('Dashboard', '/dashboard', 'Confirm which linked child and school you are viewing. If a child is missing, ask the school to check your guardian link.'),
    step('Attendance', '/dashboard/attendance', 'Review the dates and statuses. Ask the school office about any entry that needs correcting.'),
    step('Assignments', '/dashboard/assignments', 'Check due dates and instructions for your linked learner.'),
    step('Grades', '/dashboard/grades', 'Review the results available to your family and ask the school about anything you cannot see.'),
  ]},
  { id: 15, key: 'publish-opportunities', category: 'Campus life', title: 'Publish an opportunity', description: 'Set eligibility, audience and application dates before publishing.', icon: '📣', duration: '4 min', roles: leaders, steps: [
    step('Opportunities', '/dashboard/opportunities', 'Create a draft with a clear title, eligibility and, if needed, an application link. Open the link yourself before sharing it.'),
    step('Opportunities', '/dashboard/opportunities', 'Select the intended roles and check the opening and closing dates before publishing. Readers only see published opportunities during their application window.'),
    step('Opportunities', '/dashboard/opportunities', 'Archive listings you want to retire. Archived listings cannot be reopened.'),
  ]},
  { id: 16, key: 'school-events', category: 'Campus life', title: 'Plan and review school events', description: 'Keep dates, locations and audience details current.', icon: '📅', duration: '4 min', roles: campus, steps: [
    step('Events', '/dashboard/events', 'Review the calendar for date conflicts and check the location and time. If you manage the calendar, update the existing event when plans change.'),
    step('Events', '/dashboard/events', 'Open the event again to confirm the displayed dates and status. Share only details intended for the school audience.'),
  ]},
  { id: 17, key: 'transport-workflow', category: 'Campus life', title: 'Manage transport and driver records', description: 'Keep routes and assigned people current.', icon: '🚌', duration: '5 min', roles: leaders, steps: [
    step('Drivers', '/dashboard/drivers', 'Check for an existing driver profile. Update current documentation and status before assigning transport work.'),
    step('Transport', '/dashboard/transport', 'Confirm route names, pickup details and assignments. Recheck the route when a vehicle or driver changes.'),
  ]},
  { id: 18, key: 'driver-guide', category: 'My school', title: 'Use your driver workspace', description: 'Review your route and keep your own details current.', icon: '🚌', duration: '4 min', roles: ['driver'], steps: [
    step('Transport', '/dashboard/transport', 'Check the route and details your school has assigned. Report any discrepancy to the transport coordinator.'),
    step('Driver profile', '/dashboard/driver-profile', 'Use your own profile to check your information and documents. Follow school procedures when reporting an incident.'),
  ]},
  { id: 19, key: 'wellbeing-records', category: 'Campus life', title: 'Handle health and discipline records', description: 'Record necessary details and respect school access controls.', icon: '📋', duration: '5 min', roles: leaders, steps: [
    step('Health', '/dashboard/health', 'Confirm the learner before recording essential details. Avoid copying sensitive health information into ordinary notes or group messages.'),
    step('Discipline', '/dashboard/discipline', 'Record the facts, date and follow-up. Review the learner and incident details before saving.'),
  ]},
  { id: 20, key: 'reporting', category: 'Reporting', title: 'Review reports and dashboard figures', description: 'Use the right school and filters before relying on totals.', icon: '📊', duration: '5 min', roles: leaders, steps: [
    step('Reports', '/dashboard/reports', 'Choose the report, check the date range and filters, then compare the result with the source records.'),
    step('Analytics', '/dashboard/analytics', 'Check the current school context and reporting period. Treat empty results as missing records until you check the filters and the source data.'),
  ]},
  { id: 21, key: 'message-drafts', category: 'Communications', title: 'Prepare an SMS or email draft', description: 'Build templates, review recipients and interpret delivery logs.', icon: '✉️', duration: '5 min', roles: leaders, steps: [
    step('Templates', '/dashboard/templates', 'Choose SMS or email. Add a subject for email and insert tokens from the supported placeholder list.'),
    step('Bulk Messaging', '/dashboard/bulk-messaging', 'Review the exact recipients and preview the resolved text. When the banner shows draft-only mode, delivery is unavailable.'),
    step('Notification Logs', '/dashboard/notification-logs', 'Use the channel and status filters to check recorded outcomes. A prepared draft is not a delivery attempt.'),
  ]},
  { id: 22, key: 'roles-security', category: 'Setup and access', title: 'Set roles and review access', description: 'Separate school membership, permissions and school settings.', icon: '🔒', duration: '5 min', roles: leaders, steps: [
    step('Roles', '/dashboard/settings?tab=roles', 'Start with the smallest set of permissions the person needs. Review whether the assignment applies to the school or a narrower scope before saving.'),
    step('Users', '/dashboard/settings?tab=users', 'Confirm the person and current school before assigning roles. Keep school access separate from IEOSUIA platform administration.'),
    step('Security', '/dashboard/settings?tab=security', 'Review the session policy and confirm the settings apply to the intended school.'),
  ]},
  { id: 23, key: 'tasks-and-notices', category: 'My school', title: 'Follow up tasks and notices', description: 'Track work and review internal notifications.', icon: '✅', duration: '4 min', roles: office, steps: [
    step('Tasks', '/dashboard/tasks', 'Check the assignee, due date and status. Update the existing task as the work progresses.'),
    step('Notifications', '/dashboard/notifications', 'Open a notice to review the details before marking it read. A read notice does not complete the related task.'),
  ]},
  { id: 24, key: 'student-day', category: 'My school', title: 'Plan your school day', description: 'Check classes, attendance and events in a few steps.', icon: '🎒', duration: '3 min', roles: ['student'], steps: [
    step('Timetable', '/dashboard/timetable', 'Check the day and your scheduled classes or courses.'),
    step('Attendance', '/dashboard/attendance', 'Review your own attendance. Ask your school if a record looks wrong.'),
    step('Events', '/dashboard/events', 'Open an upcoming event to check its date, place and instructions.'),
  ]},
  { id: 25, key: 'alumni-directory', category: 'People', title: 'Maintain alumni records', description: 'Keep historical records separate from current enrollment.', icon: '🎓', duration: '3 min', roles: leaders, steps: [
    step('Alumni', '/dashboard/alumni', 'Search before adding a record and verify the graduation year. Keep contact information limited to what your school needs and is permitted to retain.'),
    step('Learners', '/dashboard/students', 'Check the existing learner record and its enrollment status before creating an alumni entry.'),
  ]},
];
