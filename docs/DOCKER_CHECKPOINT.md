# Isolated Docker checkpoint

Checkpoint 2 adds the [canonical local migration/recovery contract](CANONICAL_MIGRATIONS.md), [security role matrix](CHECKPOINT2_SECURITY_POLICY.md), [2A report](audits/2026-11-11-CHECKPOINT-2A.md) and [2B report](audits/2026-11-12-CHECKPOINT-2B.md). Fresh init applies the complete pinned manifest before synthetic fixtures. Initialization waits for the exact init container's successful exit; already marked databases are retained without automatic upgrade. Historical and failed checkpoint volumes must remain intact. These are local synthetic gates, not deployment authority.

Run from the Academixy repository, with Docker Desktop (Linux containers), Python 3 and Node installed. This runner never reads host `.env`, FTP settings or real data. The `.dockerignore` is an allowlist. Do not replace its generated synthetic secrets with real credentials.

```powershell
$checkpointRun = python scripts/checkpoint/capture.py init
python scripts/checkpoint/prepare.py $checkpointRun
python scripts/checkpoint/run.py $checkpointRun build
python scripts/checkpoint/run.py $checkpointRun up
python scripts/checkpoint/run.py $checkpointRun verify
python scripts/checkpoint/run.py $checkpointRun inspect
python scripts/checkpoint/run.py $checkpointRun status
python scripts/checkpoint/run.py $checkpointRun down
```

Read each command's exit status. Verification deliberately returns nonzero while static quality or launch-area checks fail. Never reinterpret that as a passing release. Raw command logs and JSON exit/duration receipts are under `storage/checkpoints/<UTC-run>/`; browser screenshots, boundary results and the aggregate runner receipt are in its `container/` subdirectory. These are ignored private artifacts. Fixture accounts and synthetic secrets remain private; publish only the sanitized report, not the whole evidence directory.

The unique Compose project owns one new database volume. There is no host database port. Apache, MariaDB and the runner share the web network namespace so the existing local-only loopback database guard remains intact. The only declared HTTP host binding is `127.0.0.1:8095`; Docker internal-network publishing behavior must be verified on the local engine. The integration/browser tests use Apache directly inside this isolated namespace. Host port 8080 belongs to Africa Academy and is not the Academixy Docker endpoint. The separate Windows Academixy development URL is 8090.

The internal network has no external delivery route. The application uses generated `APP_ENV=local` configuration, private upload storage outside both document root and API alias, log-only application email, real MariaDB persistence and a compiled Vite frontend. Runtime database grants allow DML only; migration tooling uses a separate user limited to this disposable schema. Synthetic fixture accounts use random private passwords and reserved test email domains.

Bootstrap applies the original base schema before its demo-data section and the three existing hash-recorded core PHP migrations. It refuses a nonempty database lacking its marker or matching fixture receipt. It never resets existing data. A partially applied migration requires diagnosis and a new checkpoint project, preserving the failed volume. Legacy SQL sources are inventoried but are not blindly executed; communications/payroll coverage gaps remain explicit.

If the preserved core runner stops at a failure, `remaining` executes its later suites independently, retains the failed run receipt, and respects the real login rate limiter. It never upgrades the stopped run to a pass.

`retain-check` verifies the same initialized checkpoint is retained. `restart` restarts only this project's web/database; `down` removes this project's containers/network **and retains its database volume and host evidence**. Resume the same run with `up`. There is deliberately no reset, `down -v`, global prune, or automatic volume deletion command.

The runner preserves the existing core checks and records hash-addressed container-copy adapters for endpoint ports, Chromium executable and exact isolated database-name assertions. Original test source is not weakened. Built browser checks run against compiled assets through Apache rather than Vite preview; historical result wording is retained, so consult `adapters.json` and the aggregate scope. Full source PHP syntax also runs independently on the host. Maintenance/source PHP is denied over HTTP by the application rules and checkpoint vhost.

The local capture server accepts only marked synthetic `.test` email / `+270000...` SMS payloads and returns `delivered:false`. Its contract test is not proof that application SMS, a campaign worker or a real provider works. Legacy outbound send URLs are refused by the checkpoint vhost. No external email, SMS, purchase, charge or payroll action belongs in this checkpoint.

Checkpoint 3A replaces the active Playwright target and simulated database helpers with marker-guarded Apache execution and a CLI-only, read-only MariaDB bridge. Both default-discovered suites execute 108 tests across Chromium, Firefox and WebKit. Two older non-default `*.playwright.ts` prototypes remain unaccepted; do not run them against host services. See the [3A report](audits/2026-11-12-CHECKPOINT-3A.md), [contract matrix](audits/2026-11-12-CHECKPOINT-3A-CONTRACT-MATRIX.md) and [per-action ledger](audits/2026-11-12-CHECKPOINT-3A-ACTION-COVERAGE.json).

After a fresh isolated run's `build` and `up`, use `preflight3` for the synthetic fixtures and focused user/room contracts, then `phase3a` for the full API/browser set. Run `storage`, `migration-tests` and `inspect` independently and retain every numbered attempt. Browser HTML/JSON/JUnit reports and failure artifacts are saved under the host run's `container/phase3a-<attempt>/` directory. The phase command still returns nonzero while TypeScript or lint fails; a bounded contract pass does not establish release readiness. On this engine host publication of 8095 was ineffective, so the accepted browser runs use only the isolated web namespace. Finish with scoped `down`, which retains the database volume and artifacts.

Before copying any configuration to an authorized staging environment, independently verify that hosting's Apache/PHP extensions, rewrite support, upload sizes, filesystem ownership and private storage match requirements. Local Docker evidence does not establish staging/production readiness or authorize deployment.

Checkpoint 3B adds `npm run typecheck` for application, tooling and active browser/helper sources, with application `noImplicitAny` enabled. The Docker runner also records `test-typescript` independently; static checks remain mandatory. `scripts/checkpoint3b/gate.py` retains every 3A regression gate and additionally checks static quality, the recorded npm audit, dependency compatibility, preserved lint inputs and unchanged backend sources. See the [3B report](audits/2026-11-12-CHECKPOINT-3B.md) and [remaining backlog](audits/2026-11-12-CHECKPOINT-3B-BACKLOG.md). Lint warnings remain visible; a zero-error quality checkpoint does not establish business acceptance or authorize deployment.
