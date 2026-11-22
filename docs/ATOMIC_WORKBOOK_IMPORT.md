# Atomic workbook import

Administrators can import related school directories from one reviewed XLSX workbook or structured PDF. The browser sends all supported sections to one preview endpoint, and the API stores one immutable receipt. Commit creates every section in one database transaction; any validation or write failure rolls the whole workbook back.

## Explicit references

References never use names, row positions, or fuzzy matching. A new teacher, class, parent, or student may declare an `import_ref` of 1–64 letters, numbers, dots, underscores, or hyphens. Related rows use:

| Column | Target worksheet |
| --- | --- |
| `teacher_ref` | `teachers.import_ref` |
| `class_ref` | `classes.import_ref` |
| `parent_ref` | `parents.import_ref` |
| `student_ref` | `students.import_ref` |

Use the existing `*_code` columns when the target record already exists. A row cannot provide both the code and workbook reference for the same relationship. Parent/student cycles are created in a deferred relationship pass inside the same transaction.

## Safety and recovery

- Workbook access requires the administrator-level `settings.update` permission and remains school scoped.
- The combined extracted CSV payload is limited to 1 MB, each worksheet to 200 records, and the workbook to 1,000 records.
- Password columns are rejected.
- Identical preview requests recover the existing receipt.
- Commit is guarded by the workbook token, a database advisory lock, a row lock, and a terminal immutable response.
- Newly created family relationships publish a non-sensitive `student.parent_linked` domain event in the same transaction for downstream workflow automation.
- An unknown commit outcome must be reconciled through `GET /imports/workbook/operations/{token}` using the same token. Do not create a replacement preview.

The migration and controller have source/static coverage only in this checkpoint. MariaDB transaction, API, and rendered browser acceptance remain separate release gates.
