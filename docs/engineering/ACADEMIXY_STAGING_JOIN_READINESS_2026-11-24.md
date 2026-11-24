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
- a separate virtual host and document root, not a directory below production `public_html`;
- a private sibling root for the environment file, upload storage, mail capture, sentinel, logs, and rollback package;
- a new synthetic MariaDB database and least-privilege user with no production grants;
- separate JWT and auth-flow keys and a staging-only confidential Invoices client secret;
- a synthetic owner/school/company/document fixture only—no copied production school, user, student, or invoice data;
- exact callback registrations and exact-origin CORS/CSP admission;
- protected application/log readback that proves the active PHP worker loaded the staging checkpoint and selected database before the first write.

No existing Academixy hosted staging origin or private staging database has yet been verified. Therefore the present package is **not ready for hosted activation**.

## Verified hosting ownership and exact resource candidate

A read-only cPanel API inventory on 24 November 2026 confirmed that account `sxndfomx` owns the main domain `academixy.com`. The account exposes the subdomain, AutoSSL, MySQL and API-token features. Its only current subdomain is `media.academixy.com`; `staging.academixy.com` does not exist. MySQL prefixing is `sxndfomx_`, with a 64-character database-name limit and 47-character username limit. The domain uses the hosting cluster nameservers; manual simple-zone editing is disabled, so subdomain creation must create and then read back the hosting-managed DNS record.

The proposed isolated allocation is:

- host: `staging.academixy.com`;
- document root: `/home/sxndfomx/staging.academixy.com` (outside `/home/sxndfomx/public_html`);
- private root: `/home/sxndfomx/academixy-staging-private-v1`;
- private children: `uploads`, `mail-capture`, `logs`, and `rollback`, all mode `0700`;
- environment and sentinel: private files mode `0600`;
- database pattern: `sxndfomx_academixy_stage_<8 random lowercase alphanumeric characters>`;
- database user pattern: `sxndfomx_academixy_stage_<4-8 random lowercase alphanumeric characters>`.

Resource provisioning must remain closed to traffic: capture the domain/database/user/SSL inventory; create the document root and install a deny-all rule before mapping the subdomain; create the private directories; create the dedicated database/user and grant that user only that database; then add the subdomain and request AutoSSL. Read back the exact document root, DNS result, certificate state and database grants while ingress remains denied. A timeout produces an unknown outcome and requires exact re-inventory—never a blind retry.

Before application upload, rollback may delete only those exact newly named resources after confirming they remain unused and empty. It must not touch `public_html`, the production database/user, `media.academixy.com`, or any existing certificate. Application upload, schema migration, synthetic fixture creation, client registration, secret installation and opening ingress are later independent gates.

## Activation sequence

1. Provision the isolated host resources above with all feature flags off.
2. Install a manifest-pinned application package and private staging environment.
3. Verify the sentinel, selected database identity, migrations, CORS, TLS, cookie isolation, mail capture, and anonymous denial before creating data.
4. Register the two staging clients separately: the public OIDC client and the suspended confidential Invoices client.
5. Install the confidential secret privately, acknowledge custody, then activate only the named client.
6. Create isolated synthetic fixtures and run Central login, connection consent, selected-document read, mobile/desktop, role loss, replay, outage, callback/revoke races, and recovery checks.
7. Preserve all receipts and obtain an independent source/runtime review before any release decision.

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
