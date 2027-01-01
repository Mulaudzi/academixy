# Academixy • Running a school

**Local candidate for primary and high schools.** These steps describe the school workspace after it is enabled. Use the school name at the top of each screen to confirm where you are working. An account may have a different role at each school.

## Start a school

1. Enter the school with a verified school-owner account. A platform owner can open only schools with an existing owner or administrator membership. Opening as an administrator does not confer ownership.
2. Choose **Administration → School setup**. Confirm school information, set term dates, review the permission checklist and choose the person type responsible for deletion approvals. The recommended default is the school owner. Keep existing approvals in place when upgrading a school.
3. Add the teaching team. Under **Administration → Organisation & access**, set a supervisor, a department or grade and the person's positions. A small school can link a teacher directly to the owner. Leave out posts the school does not use.
4. Add classes, grades and subjects. Assign teachers and save the timetable. Use **Import school data** or enter learners individually. Review suggested spreadsheet columns and resolve possible duplicates and missing relationships before committing.
5. Link guardians to their own children. A learner record can participate in day-to-day teaching without a login. A person who works at the school and is also a guardian needs the correct family record, an owner offer and their own acceptance.
6. Choose **Check progress**. The list reads saved school data, so it can be reopened later. Optional contact preferences and missing learner accounts do not prevent teaching. Ask Lufuno “What is missing from school setup?” for help with the next step.

### Two separate steps for people

* **Add a record** in People creates a directory entry. Imports also create records. Neither gives the person access to Academixy.
* **Administration → Create user** prepares a private, one-use invitation for a verified IEOSUIA identity. Review the person, role, record and permitted work before confirming. Share the link privately. It expires in two days. Cancel a mistaken invitation and create a fresh one. Changing the appointment or authority can invalidate a pending invitation.

A person allowed to create ordinary users cannot grant themselves more access. Only the owner can invite an administrator or attach an initial appointment. An owner can separately check an existing, verified member against a matching directory entry. Never select a record based on a similar name.

**Deactivate** retains a record and can pause its linked school membership. **Restore** restores the eligible directory entry. The owner must separately review and resume the paused school membership under **Create user → School access**. An independent account suspension still applies. Other schools keep their own access decisions. Sign in again after access changes.

## Recommended rules

| Person | Starting responsibilities | Limits |
| --- | --- | --- |
| School owner | Confirm school rules, reporting lines, access, audit and purchases | A school membership is required. School payer consent is separate. |
| Principal | Whole-school communication and operations summaries, meetings and direct reports | No automatic audit or purchasing authority |
| Deputy, department or grade head | Coordinate a team, schedule meetings and review direct work | Teaching records still require an authorised teaching role and assignment |
| Teacher | Teach assigned learners, plan lessons, share books, request help, arrange meetings and prepare marks | A title alone never opens additional classes |
| HR officer | Employment profiles | The HR manager default also includes authorised employment PDFs. No access to learner marks through HR. |
| Administration and support | Standard duties from their school role and owner permissions | User creation, audit and purchases require separate permissions |
| Parent or guardian | Each verified child's planner, meetings, shared books and released results | No other family's records or marking keys |
| Learner with a login | Own class material, assessments, work and released results | The school can leave learner accounts out of the initial setup |

**To change a rule**, open Organisation & access, choose the person, find the permission, review the effect and confirm. Use Position rules for the supported responsibilities across a position or one unit. Review affected people first. An active block takes precedence. Require individual approval if the owner wants a case-by-case choice. Standard record actions are subject to their underlying role and record checks. Reset removes the extra restriction.

A time-limited delegation covers exactly one responsibility for direct reports, optionally in one unit. The supervisor must have that responsibility and cannot pass the delegation onward. Losing the reporting line, the underlying permission or the delegation ends its authority. Audit reading, audit export and buying credits are separate named permissions. Keep audit access out of ordinary work reports.

## A teacher's day

* In **My classes**, choose the assigned class and subject to find learners, related guardians and teaching materials. Share a released PDF textbook with the class. A guardian can open it in **Class books**.
* In **Tasks**, choose **Ask supervisor** to request work one step up or **Assign to direct report** one step down. Invite a peer to collaborate. The next person can request details, decline a request or accept it. Attach evidence, submit work and review it. A linked handoff moves just one step. After a reporting change, review frozen work before creating a replacement. **Earlier tasks** keeps the older list accessible where permitted.
* In **Meetings**, choose eligible staff or a family and the relevant child. Invitees can respond and add dates to their own calendars. Times display in South African time. Use the follow-up action to start a related task.
* In **Messages → School communication**, check recipients and duplicate or excluded contacts. Publish an internal notice in the app. SMS and email can be prepared and reviewed by another authorised person. They stay unsent. Buying credits never sends a waiting draft.
* For assessments, review draft questions and marking rules before publishing. Check uncertain answers and edit suggested marks before saving. Where the AI tools are enabled, use only anonymous excerpts. A saved mark stays private until a teacher releases it. Check the family view after release.
* In **Work reports**, choose a report and filters. Review the screen before exporting a PDF, CSV or Excel file. Answer keys require an additional permission. Ordinary communication summaries exclude private bodies. Audit export needs both audit permissions.

## Prepare or buy communication credits

1. Use **Administration → Communication credits** or **Messages → School communication → Buy communication credits**. On a phone, open **More → Messages** and choose **Buy credits**. Use a verified IEOSUIA sign-in. The built-in Test Role cannot pay.
2. To appoint a buyer, the owner chooses **Manage buyers**, selects an employee, searches for “credits” and explicitly allows **Buy communication credits**. The buyer still needs authorisation from SMS Portal.
3. Without an activated school payer, **Prepare purchase request** saves an unpaid request. If a preparation service is connected, the owner can separately request a school billing workspace. Both steps stop before payment.
4. When the school billing service supports checkout, check the exact school, payer, permitted buyer and both channel rates. Choose SMS, email or both and a whole number of credits. Review the quote in rand and its expiry. Confirm before opening the provider's payment page.
5. Return to the payment window. Only **Verified payment** with a receipt confirms success. If the browser was interrupted, filter for pending payments and check the original order. Never create another order just to check the first one. A current owner can check the original payment if a delegated buyer leaves and the provider supports this.
6. Reopen paid orders and download the purchase record. The available balance comes from SMS Portal. A simulation record has no monetary value.

**Current boundary.** The isolated checkout uses fictional funds and prices. The school workspace has no live payment adapter yet. SMS and email sending remain disabled. Do not use a personal wallet as a substitute for school billing.

See the [engineering handoff](SCHOOL_OPERATIONS_HANDOFF.md) for checks and release boundaries.
