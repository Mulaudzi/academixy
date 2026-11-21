# Checkpoint 2 security policy

This document defines the implemented permission decisions. Verification receipts and phase status are reported separately. These permissions never grant school membership.

| Policy | Owner | Master | Developer | Admin | Teacher | Student | Parent | Staff | Driver |
|---|---|---|---|---|---|---|---|---|---|
| Detailed diagnostics | Yes | Yes | Yes | No | No | No | No | No | No |
| Analytics view | Yes | Yes | Yes | Yes | Assigned classes | No | No | No | No |
| Discipline notify permission | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Payment refund permission | Yes | Yes | Yes | No | No | No | No | No | No |
| Payroll view | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Payroll period creation | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Payroll processing permission | Yes | Yes | Yes | No | No | No | No | No | No |
| Financial reports | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Contacts/groups view/manage | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Campaign view/manage/send permission | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Credit balance/history view | Yes | Yes | Yes | Yes | No | No | No | No | No |
| Browser credit settlement/deduction | No | No | No | No | No | No | No | No | No |

Owner normalizes to master in the permission registry. Unknown permissions fail closed for every role, including developer. Other existing registered permissions retain their role arrays. A permission entry is not proof that the associated financial, payroll or delivery workflow is complete. In particular, this batch does not implement a notification delivery action or validate payroll calculations/refund accounting.

School authority comes from the account's primary school or a current explicit `user_school_access` membership. Developer status no longer lists or switches into every school. Access tokens and refresh tokens recheck membership; read-only memberships cannot mutate records. Impersonation stays inside the developer's active school. The original core test's authorized developer switch receives an explicit synthetic membership; a separate unlinked school remains denied.

Communications/payroll requests authenticate and check permission before protected controller/schema operations. The server supplies the school and creator. Conflicting school selection through query, body, nested structures or headers is rejected. Referenced contact, group, campaign and refund records are resolved within the active school before controller mutation; hidden foreign records return 404. CSV imports accept actual uploaded files, never caller-provided server file paths, and validate school columns before writes.

Public health returns only availability plus a coarse database pass/fail required by the preserved monitoring contract. Ping returns a fixed acknowledgement. Detailed diagnostics requires owner/master/developer permission and contains only fixed capability booleans, without environment values, credentials, hostnames, record counts or private paths.

Private files use one canonical root through `UploadPathService`: configured `PRIVATE_UPLOAD_PATH` or the private default. Upload directories, metadata paths and resolved download/deletion targets stay inside that root. Directory symlink escapes and traversal are rejected; private storage cannot sit under the frontend document root, the API alias, or a configured public media root. Listings omit absolute paths; directory descriptions are relative. Missing files return 404, unauthenticated reads 401, foreign files 404, and unavailable/unsafe storage fails closed.

Browser credit mutations are denied because a browser role is neither a verified settlement service nor a trusted outbox accounting worker. This closes the ability to grant credits from a request body; it does not substitute a fake purchase success or claim provider integration. A future settled-payment/worker implementation needs its own scoped service authority, idempotency and reconciliation tests.

The phase 2A schema preflight intentionally returns 503 to authorized users while a required module schema is absent. It reports an upgrade prerequisite, not successful functionality. Phase 2B must install and verify the canonical schema and complete real CRUD/IDOR/bulk checks before those modules can be accepted.

Role policies are tested against actual application routes and against an ephemeral internal HTTP harness that loads the same production RBAC/authentication middleware with real MariaDB-backed sessions. The harness permits no money, payroll or message action and is not an application endpoint. It covers registry entries whose complete business action is outside this checkpoint. Actual route functionality is reported independently.
