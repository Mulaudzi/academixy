# Academixy to IEOSUIA Invoices connector

Status: source candidate only, disabled by default. This is not evidence of a live client registration, production migration or end-to-end provider acceptance.

## Boundary

- Central Auth proves the customer's identity. An `academixy-web` token is never accepted by Invoices.
- Academixy allows only a currently active, centrally linked built-in school owner/admin to initiate, inspect or revoke a connection.
- Academixy sends `school_<immutable 13-character school_code>`, never a database ID.
- Invoices owns company membership, explicit consent, selected-document grants and its own five-minute opaque bearer.
- The first slice is read-only. It does not create invoices, read balances, make payments, assign school membership or expose unselected historical documents.

## Academixy endpoints

- `POST /api/integrations/invoices/start` requires an Academixy bearer and an `Idempotency-Key` matching `^[A-Za-z0-9_-]{16,128}$`.
- `GET /api/integrations/invoices/callback` is the exact registered server callback.
- `GET /api/integrations/invoices/status` rechecks the current short-lived Invoices authority and fails closed when it cannot be verified.
- `GET /api/integrations/invoices/documents` relays only the exact documents selected in Invoices and preserves opaque UUID/cursor and exact decimal-string values.
- `POST /api/integrations/invoices/revoke` removes local access first and then requests provider revocation. Provider uncertainty is reported as pending expiry, never as active access.

The callback compares the exact central `(iss, account_type, sub)` tuple and external school reference before persistence. The PKCE verifier and delegated bearer are encrypted with a purpose-bound state key; temporary state and verifier bytes are erased after terminal handling. No credential is returned to the browser.

## Configuration

`INVOICES_INTEGRATION_ENABLED` remains `false` until joint acceptance. Enabling also requires the exact Invoices API base URL, confidential client ID/secret, exact callback URI and a random 32-byte hexadecimal `INVOICES_INTEGRATION_STATE_KEY`. Secrets belong only in the private server environment.

Production also requires `INVOICES_INTEGRATION_SCHOOL_CODE` set to the pilot's exact 13-character code. The designated pilot is `cdb8e45382e08`, mapped to `school_cdb8e45382e08` in Invoices. The server checks the selected school's stored code before initiation or document access and again during callback publication. The Invoice company owner must separately identify the company and select the documents.

The production pilot also requires `INVOICES_INTEGRATION_PROTOCOL_VERSION=3`. The authenticated start JSON includes integer `protocol_version: 3` and `expected_identity: {iss, account_type, sub}` from the server-linked customer. The exact production issuer is `https://auth.ieosuia.com`. The tuple is the caller's expected identity. Invoices still independently verifies the actual browser identity before showing companies or recording consent. Academixy independently compares the returned identity and school and rejects pre-v3 pending requests through the versioned fingerprint. A nonproduction v3 run uses its configured Auth issuer. Nonproduction fixtures with the version unset continue to test the legacy wire protocol.

The school settings panel is separately gated by `VITE_INVOICES_INTEGRATION_ENABLED=false`. When enabled for an accepted environment it is limited to the current built-in school owner/admin, preserves the same school-and-actor idempotency key after an uncertain initiation, shows exact connection states, relays opaque selected-document pages without converting decimal strings, and keeps all Invoices credentials in the backend.

## Remaining activation gates

1. Apply and verify the additive migration in a fresh disposable MariaDB database.
2. Register a non-production confidential client and exact callback with Invoices.
3. Run actual Central Auth to Academixy to Invoices consent and callback in a disposable environment.
4. Exercise real two-process callback/revocation races, current membership loss and provider-unavailable behavior.
5. Independently review the exact Academixy diff and the joint audit trail.
6. Make a separate release decision. Local source tests do not authorize deployment.

Current local evidence uses a synthetic provider transport double, intercepted browser BFF responses and database-primitive two-PDO races. It does not execute the controller against a real Invoices callback or Central Auth. Invoices-side production hardening also still requires reviewed proxy-aware rate limiting, denial/replay telemetry and exact privileged client-registration validation.
