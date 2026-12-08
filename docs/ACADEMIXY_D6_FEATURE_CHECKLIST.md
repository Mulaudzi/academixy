# Academixy school product checklist

Use this checklist to track implementation and release. Mark a feature complete when its end-to-end workflow is ready to use. Track isolated and hosted verification separately.

## Parent experience and school communication

- [x] Parent home with latest class notices, upcoming trips, and replies due for linked children. Verified in isolated Chrome at phone width, including opening the correct slip and clearing the action after a reply.
- [x] First School Inbox and calendar with dated, class-scoped trip notices. Verified in isolated Chrome.
- [x] Publish a class trip slip, capture one authenticated guardian response per learner, and show outstanding responses. Verified in isolated Chrome and the API suite.
- [x] Flag learners without a linked guardian account on the staff permission-slip roster. Verified with linked and unlinked fixture learners.
- [x] Cancel trips with a guardian-visible reason and close replies. Let school leadership correct recorded responses with the original decision, previous and new decisions, reason, actor, and timestamps preserved. Verified in isolated Chrome and the API suite.
- [x] Publish in-app announcements for the whole school, a grade, or a contact group. Verified with intended recipients, other recipients in the same school, and a second school through the isolated API and Chrome. School leadership can review its own school’s published announcements.
- [x] Schedule in-app announcements, attach a protected PDF (up to 2 MB), and track one acknowledgement per recipient. School leadership can review acknowledgement counts, names and times. The selected audience only gains attachment and acknowledgement access once the notice is published. The isolated run passed 200 HTTP checks, replay of all 36 migrations, and Chrome verification of scheduling, mobile PDF download, acknowledgement, and leadership reporting. Deployed to all schools through School Inbox. The exact release passed a 32-to-34 migration rehearsal, 105 isolated HTTP checks, and mobile Chrome testing. Hosted file and schema readback and anonymous access checks passed. Signed-in hosted acceptance is still open.
- [x] Let guardians submit absence notes and request school contact email or phone updates for their linked learners. School leadership can approve or decline requests and leave a review note. Approved contact changes update the guardian record and school contact directory. Absence review is tracked separately from attendance. Verified with 52 HTTP checks, replay of all 37 migrations, and mobile guardian submission through school leadership review in Chrome. Deployed as the first School Inbox view. Production file and migration readback passed, and signed-in hosted acceptance remains open.
- [ ] Connect published marks, timetables, attendance, assignments, and fee statements to the parent home.
- [ ] Add cross-school child switching, a combined family calendar, and limited delegated viewer access.
- [ ] Add notifications and channel preferences. Start with push, then integrate email, SMS, and WhatsApp delivery and tracking.
- [ ] Ship Android and iPhone apps after the mobile workflows are usable.
- [ ] Verify School Inbox announcements and guardian requests on the hosted test school with genuine staff, guardian, and learner accounts. Cover scheduled release, restricted PDF downloads, acknowledgement reporting, and guardian request submission and review. Class trip slips and calendars still need a hosted release.

## Fees and school administration

- [ ] Recurring fee runs, family statements, discounts and exemptions, plans, and term fee reminders.
- [ ] One-off learner charges, online school fee payments, automatic allocation, unmatched-payment review, and refunds.
- [ ] Keep school fee collection separate from Academixy subscription and add-on checkout.
- [ ] Online application forms with protected document uploads, waitlists, offers, and guardian acceptance.
- [ ] Convert accepted applications to enrolments and class placements with guardian access.
- [ ] Build a migration workflow for available d6 exports, with preview, conflict review, and opening balance reconciliation.

## Curriculum, timetable, and classroom

- [ ] CAPS assessment plans, weighting, moderation and approval, branded report cards, and parent release dates.
- [ ] Validate SA-SAMS and district submission formats with a target public school before building exports.
- [ ] Add promotion decisions, re-enrolment, class placements, and year-end preview with preserved history.
- [ ] Add rotating timetables, educator and room availability, generation, substitute cover, and published schedule changes.
- [ ] Link assignments and teacher feedback to the parent experience. Add class library organization and material attachments.
- [ ] Add teacher-reviewed assessment drafting and suggested rubric feedback, with final marks controlled by teachers.
- [ ] Add a parent assistant grounded in approved notices and policies, with source links.

