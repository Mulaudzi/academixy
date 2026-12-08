# DBE school registration

Individual school registration uses Academixy’s existing school workspace and IEOSUIA Auth signup. A match verifies the institution’s details against the imported public directory. The signup email can use any verified domain. An individual school’s National EMIS number is reserved once for its registered workspace. Multi-campus organisation registration continues through its own form.

## Import a masterlist

1. Apply the Academixy canonical DBE registration migration to the intended environment.
2. Download the latest applicable official workbook or a set of provincial files from the [DBE EMIS Downloads page](https://www.education.gov.za/Programmes/EMIS/EMISDownloads.aspx).
3. Install OpenPyXL for Excel imports. CSV imports use the Python standard library. Use a MariaDB client and a private client option file for the write step.

```sh
python scripts/ingest_dbe_masterlist.py --dry-run national.xlsx
python scripts/ingest_dbe_masterlist.py --database academixy_db --defaults-extra-file /private/dbe-import.cnf national.xlsx
```

The importer validates the entire input before a single upsert transaction. Use one release period per import. If overlapping files disagree, resolve the conflict before importing them together. A refresh updates schools present in the supplied files. It preserves records from provinces that were outside the refresh and respects closed or pending statuses supplied by DBE. The National EMIS prefix follows the official DBE workbook. For example, North West is 6, Gauteng is 7, Mpumalanga is 8, and Limpopo is 9.

Use `--seed-sample --database academixy_local_example` for 15 fictional schools. Synthetic rows are filtered out of non-local lookup and registration. Keep production imports limited to reviewed DBE releases.

## Review an unlisted school

The applicant attaches an EMIS allocation certificate or provincial registration letter and may add one supporting PDF. Each file must be no larger than 2 MB. Academixy creates the school workspace with its DBE validation status pending. It stores the documents with their checksums in the database and has no public document URL.

An authorised operator with access to the Academixy database can list pending submissions or extract one PDF using the command below. Read the result in an isolated document viewer. Export to protected storage outside the web root and handle the file under the organisation’s document retention policy.

```sh
php scripts/review-dbe-registration.php list
umask 077
php scripts/review-dbe-registration.php export 700000001 emis_proof > /private/emis-proof.pdf
```

This operator command exposes evidence for review. It does not change verification status or provide a browser-based review queue.
