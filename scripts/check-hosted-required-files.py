"""List local PHP require dependencies missing from the hosted API by filename only."""
import json
import re
from pathlib import Path, PurePosixPath

from cpanel_deployment import CPanel, ROOT

sources = [
    ROOT / "api/routes/api.php",
    ROOT / "api/controllers/AuthController.php",
    ROOT / "api/controllers/RegistrationController.php",
]
required = set()
visited = set()
pattern = re.compile(r"require_once\s+__DIR__\s*\.\s*['\"]([^'\"]+)['\"]")
while sources:
    source = sources.pop()
    if source in visited or not source.is_file():
        continue
    visited.add(source)
    base = PurePosixPath(source.relative_to(ROOT).as_posix()).parent
    for match in pattern.finditer(source.read_text(encoding="utf-8")):
        # PHP concatenates __DIR__ with a leading slash; PurePosixPath.joinpath
        # would otherwise treat that fragment as an absolute path.
        combined = base.joinpath(match.group(1).lstrip("/"))
        parts = []
        for part in combined.parts:
            if part == "..":
                if parts: parts.pop()
            elif part != ".":
                parts.append(part)
        relative = PurePosixPath(*parts).as_posix()
        required.add(relative)
        dependency = ROOT / Path(relative)
        if dependency.suffix == ".php" and dependency not in visited:
            sources.append(dependency)

panel = CPanel()
inventory = {}
unavailable_directories = []
for relative in sorted(required):
    posix = PurePosixPath(relative)
    remote_dir = "/home/sxndfomx/public_html/" + str(posix.parent)
    if remote_dir not in inventory:
        try:
            inventory[remote_dir] = {item.get("file") for item in panel.listing(remote_dir)}
        except RuntimeError:
            inventory[remote_dir] = set()
            unavailable_directories.append(remote_dir)

missing = [relative for relative in sorted(required) if PurePosixPath(relative).name not in inventory["/home/sxndfomx/public_html/" + str(PurePosixPath(relative).parent)]]
print(json.dumps({"required_files": len(required), "scanned_files": len(visited), "unavailable_directories": unavailable_directories, "missing": missing}, indent=2))
