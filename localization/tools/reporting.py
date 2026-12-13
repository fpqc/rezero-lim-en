"""Human-readable progress on stderr, independent of machine-readable stdout."""
import sys
from datetime import datetime, timezone


def report(message):
    stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    print(f"[{stamp}] {message}", file=sys.stderr, flush=True)
