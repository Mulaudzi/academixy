#!/usr/bin/python3
"""Read-only SA-SAMS adapter for a restricted Linux worker."""
import csv
import io
import json
import os
from pathlib import Path
import re
import resource
import selectors
import subprocess
import sys
import time

TABLES = {
    "General_Info": ("EMISNo",),
    "Learner_Info": ("LearnerID", "AccessionNo", "LURITSNumber", "IDNo", "Surname", "FirstName",
                     "SecondName", "BirthDate", "Gender", "HomeLanguage", "Grade", "Class", "ClassID", "Status"),
    "Parent_Info": ("ParentID", "Surname", "FirstName", "TelCell", "Email", "StreetAddress1", "Suburb", "Town", "PostalCode"),
    "Parent_Child": ("ParentID", "LearnerID", "Relation", "PrimaryContact"),
    "Classes": ("ClassID", "Grade", "ClassName"),
}

REQUIRED = {
    "General_Info": {"EMISNo"},
    "Learner_Info": {"LearnerID", "FirstName", "Surname", "Grade", "Status"},
    "Parent_Info": {"ParentID", "FirstName", "Surname"},
    "Parent_Child": {"ParentID", "LearnerID"},
    "Classes": {"ClassID", "Grade", "ClassName"},
}


def read_table(path, table, deadline):
    with subprocess.Popen(
        ["/usr/bin/mdb-export", "--date-format", "%Y-%m-%d", "--bin", "strip", str(path), table],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        env={"LC_ALL": "C.UTF-8", "MDBICONV": "UTF-8"},
    ) as proc:
        output = bytearray()
        try:
            with selectors.DefaultSelector() as ready:
                ready.register(proc.stdout, selectors.EVENT_READ)
                while time.monotonic() < deadline:
                    events = ready.select(max(0, deadline - time.monotonic()))
                    if not events:
                        raise TimeoutError
                    chunk = os.read(proc.stdout.fileno(), 65536)
                    if not chunk:
                        break
                    output.extend(chunk)
                    if len(output) > 16 * 1024 * 1024:
                        raise ValueError
                else:
                    raise TimeoutError
            if proc.wait(timeout=max(0.1, deadline-time.monotonic())):
                raise ValueError
        finally:
            if proc.poll() is None:
                proc.kill()

    csv_reader = csv.DictReader(io.StringIO(output.decode("utf-8-sig")))
    if not REQUIRED[table].issubset(csv_reader.fieldnames or ()):
        raise ValueError
    columns = TABLES[table]
    rows = []
    for row in csv_reader:
        if len(rows) >= 6000 or None in row:
            raise ValueError
        rows.append({key: row.get(key) or "" for key in columns})
    return rows


def main():
    path = Path(sys.argv[1])
    if (not path.is_absolute() or path.resolve() != path or not path.is_file()
            or not re.fullmatch(r"acxroster-[a-f0-9]{32}", path.name)):
        return 2
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_CPU, (12, 12))
    resource.setrlimit(resource.RLIMIT_AS, (256 * 1024**2, 256 * 1024**2))
    csv.field_size_limit(4096)
    deadline = time.monotonic() + 20
    try:
        output = {table: read_table(path, table, deadline) for table in TABLES}
        if len(output["General_Info"]) != 1:
            raise ValueError
        print(json.dumps(output, ensure_ascii=True, separators=(",", ":")))
        return 0
    except (OSError, ValueError, csv.Error, TimeoutError, subprocess.TimeoutExpired):
        # Never include parser diagnostics, paths or database values in the response.
        return 2


if __name__ == "__main__":
    sys.exit(main())
