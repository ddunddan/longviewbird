"""Build shareable archives using reviewed source paths and static assets only."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
OUT = ROOT / "artifacts"
ALLOWED = ROOT / "release-files.txt"
SECRET = re.compile(rb"(?:/(?:Users|home)/[\w.-]+/|[A-Za-z]:\\Users\\[^\\]+\\|"
                    rb"gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|"
                    rb"AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"
                    rb"(?:api[_-]?key|token|password|secret)\s*[:=]\s*['" + b'"' +
                    rb"]?[\w.-]{20,})", re.I)
ASSET = re.compile(r"assets/(?:index-[\w-]+\.(js|css)|daily\.worker-[\w-]+\.js|"
                   r"(?:PretendardVariable\.subset\.\d+|inter-latin-wght-normal)-[\w-]+\.woff2)")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(root, key):
    path = root / key
    require(path.is_relative_to(root) and path.resolve() == path and path.is_file(),
            f"Invalid or missing release file: {key}")
    raw = path.read_bytes()
    require(0 < len(raw) < 25 * 1024 * 1024, f"Unexpected size: {key}")
    require(not SECRET.search(raw), f"Possible local path or credential: {key}")
    # Detect accidental restoration of the former issuer tables, including stale bundles.
    if (key.startswith(("src/", "docs/")) or root == DIST) and key.endswith(
            (".ts", ".tsx", ".js", ".html", ".md", ".json")):
        for marker in ("usdMillions", "top10:", "www.ishares.com/us/products/",
                       "상위 보유 종목", "30일 중간 호가 스프레드"):
            require(marker.encode() not in raw, f"Unreviewed issuer data: {key}")
    return raw


def sources():
    paths = ALLOWED.read_text("utf8").splitlines()
    require(paths == sorted(set(paths)), "Use a sorted, unique release file list")
    files = {}
    for key in paths:
        require(re.fullmatch(r"[a-zA-Z0-9._/-]+", key) and not key.startswith("/")
                and not any(p in ("", "..", ".git", "private", "dist", "node_modules")
                            or p.startswith((".env", ".dev.vars")) for p in key.split("/"))
                and not key.endswith((".local.json", ".csv", ".sqlite", ".db", ".gz", ".zip")),
                f"Disallowed source path: {key}")
        files[key] = read(ROOT, key)
    for key in files:
        if key.endswith(".md"):
            for link in re.findall(r"\]\(([^)]+)\)", files[key].decode()):
                if link.startswith(("https://", "http://", "#")):
                    continue
                dest = (ROOT / key).parent.joinpath(link.split("#")[0]).resolve()
                require(dest.is_relative_to(ROOT) and any(
                    path == dest or path.is_relative_to(dest) for path in (ROOT / k for k in files)),
                    f"Missing link: {key} -> {link}")
    if (ROOT / ".git").exists():
        tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
        require(not (set(tracked) - set(files) - {""}), "Git contains unreviewed paths")
    return files


def assets(files):
    public = {k[7:]: value for k, value in files.items() if k.startswith("public/")}
    actual = {}
    for path in sorted(DIST.rglob("*")):
        require(not path.is_symlink(), "Build output contains a symlink")
        if not path.is_file():
            continue
        key = path.relative_to(DIST).as_posix()
        require(key in public or key == "index.html" or ASSET.fullmatch(key),
                f"Unexpected deploy file: {key}")
        actual[key] = read(DIST, key)
        if key.endswith((".js", ".html", ".json", ".css")):
            require(not any(marker in actual[key] for marker in (
                b"/api/v1/quotes", b"longviewbird-synthetic-v1", b"SIM-1", b"QUOTE_KEY")),
                f"Local quote service in public build: {key}")
    require(all(actual.get(k) == v for k, v in public.items()), "Rebuild public files")
    require("index.html" in actual and any(k.startswith("assets/daily.worker-") for k in actual),
            "Missing app or worker")
    for key in re.findall(rb'(?:src|href)="/([^"]+)"', actual["index.html"]):
        require(key.decode() in actual, "Missing linked app asset")
    require([k for k in actual if k.endswith(".json")] == ["h10-krw.json"], "Unexpected data file")
    h10 = json.loads(actual["h10-krw.json"])
    require(set(h10) == set("source url archive archiveSha256 unit first last fetchedAt sha256 fx".split())
            and h10["unit"] == "KRW per USD" and "H.10" in h10["source"]
            and all(h10[k].startswith("https://www.federalreserve.gov/") for k in ("url", "archive"))
            and all(re.fullmatch(r"\d{4}-\d\d-\d\d", d) and re.fullmatch(r"\d+(\.\d+)?", v)
                    for d, v in h10["fx"].items()), "Unexpected H.10 schema")
    config = json.loads(files["wrangler.jsonc"])
    require(set(config) == {"name", "compatibility_date", "assets", "workers_dev"}
            and config["assets"] == {"directory": "./dist", "not_found_handling": "none"},
            "Expected a static Workers deployment")
    return actual


def archive(name, files):
    target = OUT / name
    require(not target.is_symlink(), "Invalid archive destination")
    with ZipFile(target, "w", compression=ZIP_DEFLATED) as z:
        for key, data in sorted(files.items()):
            info = ZipInfo(key)
            info.external_attr = 0o100644 << 16
            z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as z:
        require(set(z.namelist()) == set(files) and all(z.read(k) == v for k, v in files.items()),
                f"Archive verification failed: {name}")
    print(f"{name}: {len(files)} files, {target.stat().st_size:,} bytes")
    return sha256(target.read_bytes()).hexdigest() + "  " + name + "\n"


def main():
    source = sources()
    dist = assets(source)
    if "--check" in sys.argv:
        print(f"Checked {len(source)} source and {len(dist)} static files")
        return
    require(not OUT.is_symlink(), "Refusing symlinked artifacts directory")
    OUT.mkdir(exist_ok=True)
    hashes = archive("longviewbird-source.zip", source)
    hashes += archive("longviewbird-static.zip", dist)
    # Public portfolio materials can be reviewed without distributing the app source.
    report = {"README.md": source["docs/showcase.md"]}
    for name in ("home-desktop.png", "home-mobile.png", "comparison-desktop.png",
                 "comparison-mobile.png", "risk-mobile.png", "settlement-desktop.png",
                 "tax-policy.md"):
        report[name] = source["docs/" + name]
    for name, content in report.items():
        if name.endswith(".md"):
            for link in re.findall(r"\]\(([^)]+)\)", content.decode()):
                require(link.startswith("https://") or link in report, "Invalid showcase link")
    hashes += archive("longviewbird-showcase.zip", report)
    checksum = OUT / "SHA256SUMS"
    require(not checksum.is_symlink(), "Invalid checksum destination")
    checksum.write_text(hashes, encoding="utf8")


if __name__ == "__main__":
    main()
