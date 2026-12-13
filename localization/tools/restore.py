"""Restore the pinned v1.2 viewer/public into a checkout. Requires 7-Zip."""
import argparse
import hashlib
import os
import shutil
import subprocess
import urllib.request
from pathlib import Path
from reporting import report

ROOT = Path(__file__).resolve().parents[2]
URL = "https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/"
PARTS = {
    "001": "8da77da5f8cdf86983bcc44daefbad0cec138b09d146b0e0c12bf2b58299b1f7",
    "002": "05a990be91ceec598a9cafb40d32a4304839dc50d222891f6480bd8ed4800aa7",
}


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sevenzip", default=shutil.which("7zz") or shutil.which("7z"))
    args = parser.parse_args()
    binary = args.sevenzip or Path(os.getenv("ProgramFiles", "."))/"7-Zip/7z.exe"
    if not Path(binary).is_file():
        parser.error("Supply --sevenzip PATH to a local 7-Zip executable")
    cache = ROOT/".release"
    cache.mkdir(exist_ok=True)
    for part, expected in PARTS.items():
        p = cache/("rezelos.7z."+part)
        if not p.exists():
            tmp = p.with_suffix(p.suffix+".partial")
            report(f"Downloading {p.name}")
            def progress(block, size, total):
                received = block * size
                interval = 128 * 1024**2
                if received and received // interval != (received-size) // interval:
                    report(f"{p.name}: {received // 1024**2} MiB received")
            urllib.request.urlretrieve(URL+p.name, tmp, progress)
            report(f"Verifying {p.name}")
            if digest(tmp) != expected:
                raise ValueError("Checksum mismatch: "+tmp.name)
            tmp.replace(p)
        else:
            report(f"Verifying cached {p.name}")
            if digest(p) != expected:
                raise ValueError("Checksum mismatch: "+p.name)
    # Extract only the runtime resources. Preserve existing local files on repeat runs.
    report("Extracting verified viewer resources")
    subprocess.run([str(binary),"x",str(cache/"rezelos.7z.001"),"viewer/public/*","-aos","-bd"],
                   cwd=ROOT, check=True)
    report("Viewer resources restored")


if __name__ == "__main__":
    main()
