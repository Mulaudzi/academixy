#!/usr/bin/env python3
"""Validate and upsert DBE masterlists into Academixy's MariaDB reference table."""
import argparse
import csv
import json
import math
from pathlib import Path
import re
import subprocess
import sys

PROVINCES = ("Western Cape", "Eastern Cape", "Northern Cape", "Free State", "KwaZulu-Natal",
             "North West", "Gauteng", "Mpumalanga", "Limpopo")
PROVINCE_CODES = {"WC": 1, "EC": 2, "NC": 3, "FS": 4, "KZN": 5, "NW": 6,
                  "GT": 7, "GP": 7, "MP": 8, "LP": 9, "LIM": 9}
FIELDS = {
    "nat_emis": ("NatEMIS", "EMIS", "National EMIS Number", "EMIS Number"),
    "official_name": ("Official_Institution_Name", "Institution_Name", "School Name", "Official School Name"),
    "province": ("Province", "Province Name", "ProvinceCD", "ProvinceCode"),
    "district": ("EIDistrict", "Education District", "District"),
    "circuit": ("EICircuit", "Circuit"),
    "sector": ("Sector", "Funding Type"),
    "phase": ("Phase_PED", "Phase", "School Phase"),
    "status": ("Status", "Practical Status", "Operational Status"),
    "street_address": ("StreetAddress", "Physical Address", "Address"),
    "town_city": ("Town_City", "Town", "City"),
    "postal_code": ("PostalCode", "Postal ZIP", "Postcode"),
    "telephone": ("Telephone", "Phone", "Telephone Number"),
    "latitude": ("GIS_Latitude", "GIS_Lat", "Latitude"),
    "longitude": ("GIS_Longitude", "GIS_Long", "Longitude"),
}
LIMITS = {"official_name": 255, "district": 160, "circuit": 160, "sector": 80, "phase": 100,
          "status": 40, "street_address": 1000, "town_city": 100, "postal_code": 10, "telephone": 50}


def key(value):
    return re.sub(r"[^a-z0-9]", "", str(value or "").lower())


def matrix(path):
    if path.suffix.lower() == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as source:
            dialect = csv.Sniffer().sniff(source.read(8192), delimiters=",;\t")
            source.seek(0)
            yield path.name, csv.reader(source, dialect)
    elif path.suffix.lower() == ".xlsx":
        from openpyxl import load_workbook
        workbook = load_workbook(path, read_only=True, data_only=True)
        try:
            for sheet in workbook:
                yield sheet.title, sheet.values
        finally:
            workbook.close()
    else:
        raise ValueError(f"Expected CSV or XLSX: {path.name}")


def text(value):
    if value is None:
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    normalized = " ".join(str(value).split())
    return None if normalized.casefold() in ("", "null", "n/a", "-") else normalized


def coordinate(value, bound):
    if value is None:
        return None
    try:
        number = float(value.replace(",", "."))
    except ValueError:
        return None
    if not math.isfinite(number) or abs(number) > bound:
        return None
    return number


def row(values, indexes, filename):
    data = {field: text(values[index]) if index is not None and index < len(values) else None
            for field, index in indexes.items()}
    emis = data["nat_emis"] or ""
    if re.fullmatch(r"[0-9]{1,9}", emis):
        emis = emis.zfill(9)
    if not re.fullmatch(r"[1-9][0-9]{8}", emis) or not data["official_name"]:
        raise ValueError("Missing school name or invalid National EMIS number")
    province = PROVINCES[int(emis[0]) - 1]
    supplied = data["province"]
    if supplied:
        known = int(supplied) if re.fullmatch(r"[1-9]", supplied) else PROVINCE_CODES.get(supplied.upper())
        full_name = key(province) == key(supplied)
        if not full_name and known != int(emis[0]):
            raise ValueError(f"Province disagrees with official National EMIS prefix {emis[0]}")
    data.update(nat_emis=emis, province=province, source_file=filename[:255], is_sample=0)
    if data["postal_code"] and data["postal_code"].isdigit():
        data["postal_code"] = data["postal_code"].zfill(4)
    for coordinate_name, bound in (("latitude", 90), ("longitude", 180)):
        data[coordinate_name] = coordinate(data[coordinate_name], bound)
    for field, limit in LIMITS.items():
        if data[field] is not None and len(data[field]) > limit:
            raise ValueError(f"{field} exceeds {limit} characters")
    return data


def read_files(paths):
    seen = {}
    for path in paths:
        before = len(seen)
        recognized = False
        for sheet, values in matrix(path):
            header = None
            for number, values_row in enumerate(values, 1):
                if header is None:
                    columns = {key(value): index for index, value in enumerate(values_row) if value}
                    match = {field: next((columns[key(alias)] for alias in aliases if key(alias) in columns), None)
                             for field, aliases in FIELDS.items()}
                    if match["nat_emis"] is not None and match["official_name"] is not None:
                        header = match
                        recognized = True
                    elif number >= 25:
                        break
                    continue
                if not any(text(value) for value in values_row):
                    continue
                try:
                    record = row(values_row, header, path.name)
                    previous = seen.get(record["nat_emis"])
                    if previous and any(previous[field] != record[field] for field in FIELDS):
                        raise ValueError("Conflicting duplicate National EMIS records")
                    seen[record["nat_emis"]] = record
                except ValueError as error:
                    raise ValueError(f"{path.name} / {sheet} / row {number}: {error}") from error
        if not recognized or not seen or (len(seen) == before and before == 0):
            raise ValueError(f"No usable school rows in {path.name}")
    return list(seen.values())


def sample_rows():
    towns = ("Paarl", "Makhanda", "Kimberley", "Welkom", "Howick", "Rustenburg",
             "Johannesburg", "Mbombela", "Polokwane")
    for index in range(15):
        province = index % 9
        emis = f"{province+1}9990{index:04d}"
        record = dict.fromkeys(FIELDS)
        record.update(nat_emis=emis, official_name=f"{towns[province]} Demo School {index+1}",
                      province=PROVINCES[province], district="Demo District", sector="Public",
                      phase="Primary School", status="Open", street_address="1 Fixture Road",
                      town_city=towns[province], postal_code="0001", telephone="010 555 0100",
                      source_file="synthetic-sample", is_sample=1)
        yield record


def literal(value):
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    return "CONVERT(X'" + value.encode("utf-8").hex() + "' USING utf8mb4)"


def import_rows(options, rows):
    columns = tuple(FIELDS) + ("source_file", "is_sample")
    changes = ",".join(f"`{field}`=VALUES(`{field}`)" for field in columns if field != "nat_emis")
    if options.seed_sample:
        # Never overwrite an official row with generated data, even in a fixture.
        changes = "`nat_emis`=`nat_emis`"
    args = [options.client]
    if options.defaults_extra_file:
        args.append("--defaults-extra-file=" + str(options.defaults_extra_file.resolve(strict=True)))
    args.extend(["--database=" + options.database, "--batch", "--default-character-set=utf8mb4"])
    sql = ["START TRANSACTION;"]
    for start in range(0, len(rows), 250):
        batch = [",".join(literal(row[field]) for field in columns) for row in rows[start:start+250]]
        sql.append("INSERT INTO dbe_schools (" + ",".join(columns) + ") VALUES (" + "),(".join(batch)
                   + ") ON DUPLICATE KEY UPDATE " + changes + ";")
    sql.append("COMMIT;")
    result = subprocess.run(args, input="\n".join(sql).encode("ascii"), capture_output=True)
    if result.returncode:
        raise ValueError(f"MariaDB client failed with exit {result.returncode}. Check the target, access and migration.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="*", type=Path)
    parser.add_argument("--seed-sample", action="store_true", help="Insert 15 synthetic schools in an isolated local DB")
    parser.add_argument("--dry-run", action="store_true", help="Validate files without opening a database connection")
    parser.add_argument("--client", default="mariadb")
    parser.add_argument("--defaults-extra-file", type=Path, help="Private MariaDB client option file")
    parser.add_argument("--database", help="Explicit Academixy database to import into")
    options = parser.parse_args()
    if bool(options.files) == options.seed_sample:
        parser.error("Supply DBE files or --seed-sample")
    if not options.dry_run and not re.fullmatch(r"[A-Za-z0-9_]{1,64}", options.database or ""):
        parser.error("Provide an explicit database name")
    if options.seed_sample and not options.dry_run and not re.fullmatch(r"academixy_local_[a-z0-9]+", options.database):
        parser.error("Synthetic samples require an academixy_local_* database")
    try:
        rows = list(sample_rows()) if options.seed_sample else read_files(options.files)
        if not options.dry_run:
            import_rows(options, rows)
    except (ValueError, OSError, ImportError, csv.Error) as error:
        print(str(error), file=sys.stderr)
        return 1
    print(json.dumps({"validated": len(rows), "written": 0 if options.dry_run else len(rows),
                      "sample": options.seed_sample, "provinces": sorted({row["province"] for row in rows})}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
