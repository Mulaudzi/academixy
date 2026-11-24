# Academixy joint staging readiness

Status: **local candidate only; not provisioned, activated, uploaded, or deployed**.

## Fixed environment contract

The earlier `/staging` path approach is rejected because it can share a PHP worker, process environment, document root, cookies, and accidental production database fallback. The accepted candidate is a separate origin:

- Academixy: `https://staging.academixy.com`
- Academixy API: `https://staging.academixy.com/api`
- staging identity issuer: `https://invoices.ieosuia.com/staging/identity`
- Academixy OIDC client: `academixy-staging-web`
- OIDC callback: `https://staging.academixy.com/api/auth/ieosuia/callback`
- Invoices API: `https://invoices.ieosuia.com/staging/api`
- Invoices confidential client: `academixy-invoices-staging-v1`
- Invoices return callback: `https://staging.academixy.com/api/integrations/invoices/callback`
- staging media URL: `https://staging.academixy.com/api/uploads` (authenticated API downloads; no production media fallback)
- scopes: `invoices.profile.read` and `invoices.documents.read`

The integration binds the exact Central identity tuple `(iss, account_type, sub)`, the current Academixy owner/admin, and `school_<school_code>`. The existing school code is an immutable, case-sensitive, 13-character ASCII alphanumeric value. It is a correlation key, not authorization. Only documents explicitly selected by the current Invoices owner are visible.

## Six allowed Invoices operations

The Academixy backend may call only these reviewed staging operations. They are never anonymous browser routes and an Academixy login token is never an Invoices bearer.

1. `POST /external/v1/authorization-requests`
2. `POST /external/v1/token`
3. `GET /external/v1/profile`
4. `GET /external/v1/documents`
5. `POST /external/v1/introspect`
6. `POST /external/v1/revoke`

The confidential client secret and opaque access token remain server-side. The browser receives neither. The local connector stays disabled until the client is registered in the named staging environment and the secret is installed into the private environment through an approved protected channel.

## Fail-closed application boundary

The staging package carries a manifest-pinned `api/config/staging.required` intent marker. Staging startup then requires `api/config/environment.path`, whose target is an absolute private file outside the public root. The marker prevents an unset host `APP_ENV` plus a missing pointer from selecting the production default file. Staging does not accept a process-environment fallback. Startup rejects:

- a production URL, callback, identity issuer, API mount, or production-style database name;
- a missing private-file key even when a similarly named process variable exists;
- a database account that does not use the dedicated `academixy_stage_...` naming boundary;
- missing or weak database, JWT, auth-flow, or enabled connector secrets;
- upload, mail-capture, or sentinel paths inside the public root;
- a missing, linked, non-writable private directory;
- a missing or hash-mismatched environment sentinel;
- SMTP delivery, finance, payroll, or messaging in synthetic staging;
- broad preview/localhost CORS origins in staging.

All staging mail is captured as protected synthetic evidence outside the public root. It is not sent to an external provider.

## Hosting prerequisites still required

Before any hosted mutation, the hosting operator must approve and provide all of the following as one isolated allocation:

- DNS and TLS for `staging.academixy.com`;
- a separate virtual host and a fresh dedicated document root; if hosting forces that root below `public_html`, exact Apache and PHP host guards must deny every main-domain shadow path before application or database access;
- a private sibling root for the environment file, upload storage, mail capture, sentinel, logs, and rollback package;
- a new synthetic MariaDB database and least-privilege user with no production grants;
- separate JWT and auth-flow keys and a staging-only confidential Invoices client secret;
- a synthetic owner/school/company/document fixture only—no copied production school, user, student, or invoice data;
- exact callback registrations and exact-origin CORS/CSP admission;
- protected application/log readback that proves the active PHP worker loaded the staging checkpoint and selected database before the first write.

No existing Academixy hosted staging origin or private staging database has yet been verified. Therefore the present package is **not ready for hosted activation**.

## Verified hosting ownership and exact resource candidate

A read-only cPanel API inventory on 24 November 2026 confirmed that account `sxndfomx` owns the main domain `academixy.com`. The account exposes the subdomain, AutoSSL, MySQL and API-token features. Its only current subdomain is `media.academixy.com`; `staging.academixy.com` does not exist. MySQL prefixing is `sxndfomx_`, with a 64-character database-name limit and 47-character username limit. The domain uses the hosting cluster nameservers; manual simple-zone editing is disabled, so subdomain creation must create and then read back the hosting-managed DNS record.

A second read-only server-information check returned `docroots_in_public_html_only = 1`. This blocks the original external document root on the current account. No staging domain, directory, database, database user, DNS record, certificate job, credential, or application file was created. The replacement candidate retains the separate `staging.academixy.com` origin but uses a new nested physical root, `/home/sxndfomx/public_html/_academixy_stage_v1`. It remains review-only and has not been applied.

Because that physical path is also addressable beneath the main domain, the candidate adds two independent controls. The staging package prepends an exact `Host: staging.academixy.com` Apache authorization rule to both root and API `.htaccess` files. The PHP staging marker independently rejects any non-exact host before selecting the private environment or opening a database. Requests for `academixy.com/_academixy_stage_v1/`, `www.academixy.com/_academixy_stage_v1/`, missing hosts, ports, and lookalike hosts must receive a denial before application or data access. The production parent `.htaccess` is not edited.

The generated staging API artifact removes the production API file's unconditional method-scoped `Require all granted` block before prepending the host boundary; leaving that block in place could weaken Apache authorization for static API files. The build refuses a missing/duplicate replacement or any surviving `<Limit>` grant. These host controls are not the private tester admission gate: the initial hosted resource remains deny-all, and the application package must not replace that denial until a separately reviewed private tester/operator admission mechanism is installed and verified.

The proposed isolated allocation is:

- host: `staging.academixy.com`;
- original document root (blocked by host policy): `/home/sxndfomx/staging.academixy.com`;
- replacement review candidate: `/home/sxndfomx/public_html/_academixy_stage_v1`;
- private root: `/home/sxndfomx/academixy-staging-private-v1`;
- private children: `uploads`, `mail-capture`, `logs`, and `rollback`, all mode `0700`;
- environment and sentinel: private files mode `0600`;
- database pattern: `sxndfomx_academixy_stage_<8 random lowercase hexadecimal characters>`;
- database user pattern: `sxndfomx_academixy_stage_<6 random lowercase hexadecimal characters>`.

Resource provisioning must remain closed to traffic: capture the domain/database/user/SSL inventory and the exact document-root policy; prove the nested path is absent; create it and install a deny-all rule before mapping the subdomain; create the private directories outside `public_html`; create the dedicated database/user and grant that user only that database; then add the subdomain. Read back the exact document root, owner, modes, deny-rule bytes, DNS result, certificate state and database grants while ingress remains denied. The operator does not start AutoSSL because that cPanel action is account-wide; certificate issuance remains a separately classified operation. A timeout produces an unknown outcome and requires exact re-inventory—never a blind retry.

Before application upload, rollback may delete only those exact newly named resources after confirming they remain unused and empty. It must not touch `public_html`, the production database/user, `media.academixy.com`, or any existing certificate. Application upload, schema migration, synthetic fixture creation, client registration, secret installation and opening ingress are later independent gates.

## Activation sequence

1. Obtain independent approval of the nested-root host guards, then provision the closed-ingress resources above with all feature flags off.
2. Install a manifest-pinned application package and private staging environment.
3. Verify the sentinel, selected database identity, migrations, CORS, TLS, cookie isolation, mail capture, and anonymous denial before creating data.
4. Register the two staging clients separately: the public OIDC client and the suspended confidential Invoices client.
5. Install the confidential secret privately, acknowledge custody, then activate only the named client.
6. Create isolated synthetic fixtures and run Central login, connection consent, selected-document read, mobile/desktop, role loss, replay, outage, callback/revoke races, and recovery checks.
7. Preserve all receipts and obtain an independent source/runtime review before any release decision.

## Resource-phase incident and hold

The first reviewed empty-resource run stopped on 24 November 2026 when `/execute/SubDomain/addsubdomain` refused the request. It did not retry. Read-only reconciliation confirmed: the subdomain and SSL entry are absent; the deny rule and placeholder match their expected hashes; the private root and children exist; the empty staging database/user exist and that user is granted only the staging database. cPanel reports the nested web folder as mode `0755`, not the requested `0750`, so the stale operation lock and `OUTCOME_UNKNOWN_RECONCILE_ONLY` state remain in place.

The official cPanel contract identifies subdomain creation as `SubDomain::addsubdomain` through cPanel API 2, with a home-relative `dir`, rather than the refused UAPI-style endpoint. Any recovery must therefore be a separate, explicitly invoked operation: revalidate every existing resource and deny byte, restore mode `0750`, issue one documented API 2 POST, verify the exact domain/document-root/owner and database grant, and retain the lock on any uncertainty. It may not upload the application, run SQL, register clients, trigger account-wide AutoSSL, or open ingress.

That single reviewed API 2 recovery was also explicitly refused and is consumed. The original run had no production static-file baseline; this must not be reconstructed. The recovery-before hashes for production `public_html/.htaccess` and `index.html` match the final read-only hashes, which proves only that those files did not change during recovery. The staging folder remains mode `0755` drift after cPanel's refusal, while its deny bytes remain exact. Both locks and the one-shot intent are retained, and no further automated mapping/API-family substitution is permitted.

The smallest hosting-side action is manual creation of `staging.academixy.com` in cPanel's Domains interface with document root `public_html/_academixy_stage_v1`, without changing the existing deny files, database, user, or private root. Hosting support must report the precise refusal reason if that action is unavailable. Afterward, only read-only checks may confirm exact DomainInfo root/owner/IP, deny bytes, database grants, DNS to the owned server IP, certificate state, and HTTP 403. Application installation remains a later gate.

## Rollback

Disable the Academixy and Invoices integration flags first, suspend only the named staging confidential client, invalidate its requests/codes/grants/tokens, remove the staging origin from callback/CSP admissions, and restore the prior manifest-pinned staging package. Preserve databases, audit rows, captured mail, test failures, manifests, and client-operation receipts. Do not fall back to production Auth, production databases, production callbacks, or the old `/staging` directory design.

## Local verification

Run:

```powershell
node scripts/release/verify-staging-boundary.mjs
php -l api/config/environment.php
php -l api/config/email.php
php -l api/index.php
```

This proves the local configuration boundary and synthetic mail behavior. It does not prove DNS, hosted vhost isolation, MariaDB grants, client registration, secret custody, or live staging acceptance.
