# Module materials release checks

Local candidate only. Keep SMS, email, provider calls and the recording pipeline off.

## Storage and migration

Apply the canonical manifest in order in a disposable school fixture. Verify replay. The additions are driver boarding runs and events, module guides, folder definitions, materials, private binary parts and distinct opens. No legacy recording is moved or duplicated. The existing lesson list renders in Recordings when viewing a module.

Uploads are limited to 50 MiB each and 5 GiB per school across new module materials, including drafts and copies. These limits do not count existing recordings or the separate upload centre. Files are split into 1 MiB database parts. The school row serializes quota checks. Plan database backup capacity before release. Roll back the UI and PHP together, retaining new tables and uploaded data.

## Release gates

- Verify PHP upload_max_filesize of at least 50M, post_max_size above that including multipart overhead, web server body and request time limits, PHP fileinfo and zip, and suitable database packet and transaction limits.
- Verify local clamd with current signatures at /run/clamav/clamd.ctl, PHP worker access and scan and stream limits covering the file cap. Require a clean verdict. No external scanner or scanner bypass is configured. Test clean, rejected, timed out and unavailable verdicts in isolated staging before release.
- Test real browser previews, multi-file drag and drop, a near-limit file, competing writes at the school quota, and copying between two authorized class offerings of the same module. The source must remain accessible to the teacher. Copies start as drafts.
- Confirm all existing permission checks and school isolation. Validate role-specific menus and school terminology after switching institutions.

## Local reproduction

Use the existing scripts/local/run-learning-test.py runner with a disposable portable database, --role-findings, --fixture-opcache, --manifest api/database/canonical-manifest.json and --browser-build pointing to the exact compiled site on E:. The normal isolated PHP process has sockets disabled. All valid sample uploads must be refused when the scanner is unavailable.

For the separate workflow test add --synthetic-module-scan. This changes only the temporary test copy of ModuleScanner.php to accept exact fixture hashes. It tests scheduling, access and byte delivery. It cannot prove malware detection. Never package this temporary copy for deployment.

## Windows boundary check

Run the existing isolated fixture with --defender-materials --fixture-opcache --manifest api/database/canonical-manifest.json and the portable MariaDB bin directory. Keep TEMP and TMP in the E: scratch directory. This standalone option uses the installed Windows Defender command line for one synthetic 50 MiB WAV file. A private job directory ties the local verdict to the uploaded bytes by SHA-256. PHP cannot spawn programs or open outbound sockets. No Defender settings are changed. This is a Windows test backend only. The Linux deployment still needs its own clamd service check.

The two classes represent semester one and two. The teacher has an explicit assignment to both. The test verifies the source, release and learner download digests, cross-school refusal, unassigned teacher and learner refusal, hidden drafts, one-byte overflow and school quota. The quota setup uses synthetic metadata for previous usage to avoid writing 5 GiB of disposable data. No hosted environment was accessed.
