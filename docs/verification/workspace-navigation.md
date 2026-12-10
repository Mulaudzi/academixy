# Academixy workspace navigation verification

## Cause and implementation

The sidebar used independent role lists and presentation aliases. Test Role requests went through a narrower server policy. For example, an Alumni link could appear for a Test Role whose token could never call the Alumni API.

The authenticated profile now supplies a school- and role-bound list of allowed pages and actions. It evaluates the existing RBAC definitions, active whole-school custom grants, school capabilities, provider gates and Test Role endpoint rules. The same page decisions drive desktop and mobile menus, history and direct routes, dashboard shortcuts, workspace search, and protected profile links. The API independently verifies sessions, permissions, school membership and record ownership on each request.

General creation, editing, deletion and export controls use independent action checks. Class, notice and approval controls with per-record rules keep their server-issued capabilities. The Owner’s normal session uses existing Owner permissions. Owner Test Role uses the same preview restrictions as the other Test Roles, with the existing exception for grade exports.

## Role and destination matrix

Each cell gives normal-session access first and Test Role access second. ✓ is available, · is hidden or refused, and Own limits Test Role to the fixture’s own record. A directory marked ✓ still filters records by the role’s school and relationships. An own-profile shortcut appears only when the account has a linked profile. This matrix describes the synthetic school and its enabled modules.

| Destination | Owner | Master | Admin | Developer | Teacher | Staff | Driver | Student | Parent |
|---|---|---|---|---|---|---|---|---|---|
| `/communications` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · |
| `/communications/campaigns` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/communications/contacts` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/communications/credits` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/communications/files` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · |
| `/communications/library` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | ✓ / · | · / · |
| `/communications/onboarding` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |
| `/communications/profile-setup` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/accounting` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/activity/full` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · |
| `/dashboard/admissions` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/alumni` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/analytics` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/analytics/growth` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/analytics/health` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/analytics/revenue` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/assignments` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/attendance` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/bulk-messaging` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · |
| `/dashboard/classes` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/classroom` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | ✓ / · | · / · |
| `/dashboard/customers` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer/api-tester` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer/automated-tests` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer/backups` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer/schema` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer/seed` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/developer/test-agent` | · / · | · / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/discipline` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | ✓ / · | ✓ / · |
| `/dashboard/driver-profile` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/drivers` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | · / · | · / · |
| `/dashboard/drivers/:id` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | ✓ / · | · / · | · / · |
| `/dashboard/events` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/exams` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/fees` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/grades` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/health` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | ✓ / · | ✓ / · |
| `/dashboard/invoices` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/library` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/notification-logs` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · |
| `/dashboard/notifications` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/opportunities` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · |
| `/dashboard/parent-profile` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | ✓ / ✓ |
| `/dashboard/parents` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | · / · | · / · | ✓ / ✓ |
| `/dashboard/parents/:id` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | ✓ / Own |
| `/dashboard/payments` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/payroll` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/people-import` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/reports` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · |
| `/dashboard/roster-onboarding` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/school-groups` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/school-inbox` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/schools` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/settings` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · |
| `/dashboard/staff` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | ✓ / ✓ | · / · | · / · | · / · |
| `/dashboard/staff-profile` | · / · | · / · | · / · | · / · | · / · | · / ✓ | · / · | · / · | · / · |
| `/dashboard/staff/:id` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | ✓ / Own | · / · | · / · | · / · |
| `/dashboard/student-profile` | · / · | · / · | · / · | · / · | · / · | · / · | · / · | ✓ / ✓ | · / · |
| `/dashboard/students` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/students/:id` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | ✓ / Own | ✓ / · |
| `/dashboard/subjects` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/subscriptions` | ✓ / · | ✓ / · | · / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/tasks` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | · / · |
| `/dashboard/teacher-profile` | · / · | · / · | · / · | · / · | ✓ / ✓ | · / · | · / · | · / · | · / · |
| `/dashboard/teachers` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/teachers/:id` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | ✓ / Own | · / · | · / · | ✓ / · | ✓ / · |
| `/dashboard/templates` | ✓ / · | ✓ / · | ✓ / · | ✓ / · | · / · | · / · | · / · | · / · | · / · |
| `/dashboard/timetable` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | · / · | · / · | ✓ / ✓ | ✓ / ✓ |
| `/dashboard/transport` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |
| `/help-center` | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ |

## Files and components

- Session and authorization — `api/services/WorkspaceNavigation.php`, `api/middleware/RBACMiddleware.php`, `api/services/SchoolRoleTest.php`, `api/controllers/AuthController.php`, and `api/controllers/WorkspaceReportsController.php`.
- Route and navigation — `src/config/navigationAccess.ts`, `src/config/roleMenuConfig.ts`, `src/components/auth/RouteAccessBoundary.tsx`, `src/components/auth/WorkspaceLink.tsx`, `DashboardLayout.tsx`, `WorkspaceMenu.tsx`, `WorkspaceSearch.tsx` and `SchoolTestRoleSwitcher.tsx` under `src/components/dashboard/`, `src/contexts/AuthProvider.tsx`, `src/contexts/auth-state.ts`, and `src/lib/api.ts`.
- Controls and links — `Dashboard.tsx`, `Grades.tsx`, `Library.tsx`, `Transport.tsx`, `Settings.tsx`, `Notifications.tsx`, `SchoolInbox.tsx`, and `Templates.tsx` under `src/pages/`. The same checks are applied in the people directories, bulk communications views, `TutorialContext.tsx`, `NotificationDropdown.tsx`, `ResourcePage.tsx`, `AssignmentActions.tsx`, `AdmissionActions.tsx`, `ExamMarks.tsx`, `PrivateDocuments.tsx`, and `ExportDropdown.tsx`.
- Regression fixture — `scripts/local/run-learning-test.py`, `scripts/local/learning-test-fixture.php`, `scripts/local/workspace_navigation_test.py`, and `scripts/local/workspace-navigation-browser.cjs`.

## Recorded verification

- Applied and replayed 42 migrations in disposable MariaDB.
- Passed 562 HTTP checks for all nine real session roles and all nine Test Roles, including selected-school authority and cross-school read denial.
- The route and action selector passed 12 checks for exact record paths, mismatched school and role bindings, wrong Test Role state and missing permissions. Type checking, PHP syntax validation and the frontend build passed.
- Chrome completed the individual desktop checks for all nine normal roles and all nine Test Roles across separate runs. The checks covered the sidebar, page search, direct routes, representative create and export controls, and refresh. The Test Role run also passed returning to Owner, invalid-preview fail-closed behavior, and switching to a different school role. An initial mobile check was interrupted by the second school’s tutorial. A follow-up run completed the same permission transitions and confirmed the mobile menu at 390 × 844 with zero page errors.
- The fixture keeps delivery and finance off and uses synthetic sessions. Live accounts and production data were outside test scope.

## Follow-up verification

- Learner, teacher, parent, and staff profiles now use separate server-supplied update and delete permissions. The Settings page keeps authorized school, users, roles, and security views available to read-only members and hides their write controls. The Owner setup checklist omits links to unavailable destinations.
- Updated `src/pages/{Student,Teacher,Parent,Staff}Profile.tsx`, `src/pages/Settings.tsx`, `src/components/settings/{RoleManagement,SchoolGovernance}Panel.tsx`, and `api/services/WorkspaceNavigation.php`. Added coverage in `scripts/local/workspace_navigation_test.py` and `workspace-navigation-browser.cjs`. Updated `run-learning-test.py` and `learning-browser-test.cjs` to complete the required Owner checklist before attempting to finish setup.
- The updated navigation run passed 570 HTTP checks across the nine normal roles and nine Test Roles. Chrome passed the read-only profile and settings checks, return to Owner access, expired Test Role handling, school switching, and mobile navigation with no page errors. The broader local backend regression passed 359 checks. Chrome also verified Owner school setup, role defaults, and the approval workflow. Type checking, build and syntax checks passed.

## Acceptance status

The navigation and backend checks passed locally. The matrix describes page entry and declared controls. Class membership, individual records, custom-role grants, and optional integrations can vary by school. Production and provider acceptance require their own verification.

The navigation and read-only controls went live on 10 December 2026. Production file readback and the disabled SMS and email checks passed. The production-shaped rehearsal passed 34 HTTP checks across all nine Test Roles.

Signed-in Chrome verification switched directly from Teacher to Parent and then to the Admin preview. The Admin preview displayed 50 learner rows and five teacher rows with no Add, Edit or Delete buttons. Returning to Owner restored all three controls. The manual Add Student and Add Lecturer forms opened and were closed without saving.

The live checks also confirmed one uploaded school logo in the sidebar, a working Help Center redirect, an Attendance tutorial that opened and highlighted its page, profile photo viewing and crop preview, and a notifications page with none of the four former sample notices. No record, photo or delivery was submitted during these browser checks. Saving manual records and a cropped photo was verified in isolated tests.
