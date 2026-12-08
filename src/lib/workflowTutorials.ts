import type { UserRole } from '@/contexts/AuthContext';
import type { Tutorial, TutorialStep } from '@/lib/tutorials';

const leaders: UserRole[] = ['developer', 'owner', 'master', 'admin'];
const educators: UserRole[] = [...leaders, 'teacher'];
const office: UserRole[] = [...leaders, 'staff'];
const campus: UserRole[] = [...office, 'teacher'];
const step = (title: string, path: string, content: string): TutorialStep => ({
  title, path, content, action: 'Open ' + title,
});

export const workflowTutorials: Tutorial[] = [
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
