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

## Acceptance status

The local navigation checks passed across the role and transition runs. The matrix describes page entry and declared controls. Class membership, individual records, custom-role grants, and optional integrations can vary by school. The wider classroom and governance regression stopped when its fixture tried to finish school setup without completing the checklist. Production and provider acceptance require their own verification.

The changes are in the release-candidate checkout. They have not been deployed.
