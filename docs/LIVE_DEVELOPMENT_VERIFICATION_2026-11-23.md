# Academixy live development verification — 23 November 2026

## Outcome

**PASS for the tested live, nonfinancial core.** The checks used clearly synthetic schools and people on `https://academixy.com`. Existing school records were not edited. Generated credentials and tokens were not persisted in evidence.

This is not whole-product or provider acceptance. Finance, payroll and messaging remain disabled and were verified to fail closed with HTTP 503.

## Verified live

| Area | Result | Evidence |
|---|---:|---|
| Login page, CSS and absence of demo credentials | PASS | `storage/deployments/20261123T122828806Z-live-login-page` |
| Single-school signup validation, registration, login and authenticated student page | PASS | `storage/deployments/20261123T122842353Z-live-browser-registration` |
| Admin, teacher, student, parent, staff and driver login plus 70 visible routes | PASS | `storage/deployments/20261123T122928345Z-live-role-audit` |
| Subject, teacher, class and student creation; student edit; persistence after reload | PASS | `storage/deployments/20261123T123319566Z-live-browser-core-onboarding` |
| Student and staff CSV preview, password masking, import and persistence | PASS | `storage/deployments/20261123T123421662Z-live-people-import` |
| Multi-campus signup and administrator login | PASS | `storage/deployments/20261123T123458798Z-live-browser-group-registration` |
| Health, unauthenticated boundary, blocked setup/test routes, login/logout and token revocation | PASS | `storage/deployments/20261123T123554650Z-live-smoke` |

## Totals and observations

- Six role accounts created and logged in successfully.
- Seventy role-visible routes rendered with no route failures or visible alerts.
- Core onboarding completed eight successful API mutations/readbacks.
- Two CSV rows persisted across reload with passwords absent from the preview.
- Finance, payroll and messaging endpoints returned the expected disabled response.
- One role-audit request and two registration-journey requests were aborted only because the runner navigated while background reads were completing. Their destination pages rendered and the server did not return an error.
- Synthetic records remain in the live development database for auditability; no destructive cleanup was performed.

## Still required before external pilot sign-off

1. Human UAT for mobile layout, wording, accessibility and usability across each role.
2. Mutation tests for the remaining nonfinancial modules, including admissions, attendance, assignments, exams, grades, library, transport, health, discipline, events, tasks and opportunities.
3. Upload and download tests for private documents, school logos and supported spreadsheets/PDFs.
4. Backup/restore and operational monitoring rehearsal.
5. Email/SMS provider acceptance only after those modules and credentials are deliberately enabled.
6. Finance and payroll acceptance as separate future programmes.

## Release boundary

These results establish that the tested live development workflows function. They do not prove that every action in the application works, that provider messages are delivered, or that the product is ready for unrestricted production use.
