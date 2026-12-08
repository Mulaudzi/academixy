# School roster onboarding

This feature reuses Academixy's school membership, MariaDB roster and dashboard. The setup link is in School setup under **Import learner roster**. A school selects an academic year, accepts the current agreement, uploads a roster, reviews changes, and commits the reviewed ticket.

## Deployment

- Run the roster migration through the canonical runner. No PostgreSQL dependency or second roster database is required.
- Use the approved South African tenant for the application entry point, parser, MariaDB volume, backups, encryption keys and telemetry. Verify actual residency and backup/restore behavior before enabling ingress. Region labels alone do not attest to placement.
- Configure a TLS 1.3 ingress with the server-side TLS protocol exposed to PHP as SSL_PROTOCOL. Use a dedicated service identity, resource limits and uploads bounded before PHP. Disable request-body capture and place proxy and PHP temporary storage on encrypted ephemeral media. Set ROSTER_IMPORT_REGION to the approved region and ROSTER_IMPORT_TMP_DIR to the absolute private scratch directory, outside the web root and mode 0700. The raw request body is opened only after school authorization and DPA acceptance; HTTP infrastructure can still receive it first.
- Provide an approved sandbox launcher as ROSTER_IMPORT_PARSER_WORKER with its checksum pinned by ROSTER_IMPORT_PARSER_WORKER_SHA256. Pass through the absolute file path, extension, and JSON mapping to api/cli/parse-roster-upload.php. Give the worker only the private scratch mount and the runtime files it needs, with no parser network egress or database credentials. Apply a process-group watchdog and memory cap at the worker boundary. The non-local API has no in-process parser fallback.
- Provide the approved agreement text using ROSTER_IMPORT_DPA_PATH and its version via ROSTER_IMPORT_DPA_VERSION. A changed version or content hash requires a fresh acceptance. Have the responsible party confirm the lawful basis and data-rights procedure independently of the DPA.
- Load ROSTER_IMPORT_KEY_B64 via the protected secret store. It is a base64-encoded 32-byte key-encryption key. The app generates a separate AES-256-GCM data key for each encrypted payload and binds ciphertext to the tenant and operation. Keep the key available for existing ciphertext until an approved rewrap/rotation run has completed. ROSTER_IMPORT_HIGH_RISK_FIELDS is optional and defaults off. No SA ID lookup index is created.
- Configure the CLI api/cli/cleanup-roster-imports.php to run at least once per minute under the worker account. It removes expired preview ciphertext and old scratch files. Successful jobs remove raw files in a finally block and erase preview ciphertext on commit. Crash residue expires after 15 minutes plus the sweep interval. File deletion relies on encrypted ephemeral storage; physical overwrite guarantees are outside the application.
- Keep ROSTER_IMPORT_ENABLED and VITE_ROSTER_IMPORT_ENABLED off until host, schema, privacy and format acceptance are complete. Set each to 1 to enable the API and expose the school setup link respectively.

## Export formats

- CSV and XLSX use an allowlist of roster fields and an explicit column-mapping step for unrecognized headers. The XLSX reader consumes the first standard worksheet, supports shared and inline strings, and rejects formulas. Preserve external identifiers as text in the source workbook.
- CEMIS fixture detection uses a recognized CEMIS number alongside name, surname and grade. A generic Student No can be mapped to the external learner ID. Confirm the actual WCED exporter layout before advertising automatic mapping for its variants.
- SA-SAMS uses the protected executable at ROSTER_IMPORT_MDB_WORKER, pinned by ROSTER_IMPORT_MDB_WORKER_SHA256. The supplied Linux adapter uses MDB Tools to read only the five named tables. It runs within the parser sandbox. Unsupported or encrypted Jet databases get an actionable refusal and should be exported by the school as an unlocked roster. Never ask users to submit database passwords. Real SA-SAMS table aliases and version compatibility remain unverified.
- LURITS XML requires a matching reviewed standalone schema at ROSTER_IMPORT_LURITS_XSD outside the local fixture profile. It validates against that schema with external definitions and imports refused, then compares the file's EMIS with the selected school's DBE registration. Confirm the supported submission/feedback layouts with official schema and synthetic samples.

## Privacy boundaries

Import and consent events are append-only at application/database DML level. Canonical student and guardian directory reads and authorized change requests are logged for schools with an acceptance. Their export routes log an authorized export request. Additional surfaces such as reports and third-party connectors need separate read/export coverage. The roster data-rights service de-identifies imported directory records, removes sealed fields and relations, and invalidates previews. It is an internal integration point for an approved privacy case. Account identity, downstream records, backups, legal holds, and full-school offboarding still require the organization's data-rights workflow.

## Verification

Run python tests/onboarding/run-mariadb.py with the Academixy portable MariaDB fixture installed at the existing local tooling path. It creates a separate loopback database and tests with fictional data only. Official format conformance, Linux worker isolation, TLS, storage encryption and real data-rights operations require environment acceptance.
