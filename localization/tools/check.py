"""Exercise the batch format and structural safeguards against a real release scene."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import localize as loc


def rejected(fn):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError("Validation unexpectedly accepted an invalid edit")


def main():
    source = list(loc.rows("0", 1, 1))
    row = next(r for r in source if r["kind"] == "spoken")
    key = row["id"]
    valid = dict(id=key, ja=row["ja"], en="Testing")
    for invalid in [dict(ja="stale"), dict(en=""), dict(en="{9}"), dict(en="<b>"), dict(en="🛸")]:
        rejected(lambda: loc.checked(source, {key:valid | invalid}))
    rejected(lambda: loc.checked(source, {}, complete=True))
    rejected(lambda: loc.checked(source + source[:1], {}))
    rejected(lambda: loc.checked(source, {"unknown":valid}))
    cache = loc.ROOT/".release"
    cache.mkdir(exist_ok=True)
    original = loc.LOC
    try:
        with TemporaryDirectory(dir=cache) as tmp:
            loc.LOC = Path(tmp)
            path = loc.LOC/"batch.jsonl"
            path.write_text(json.dumps(valid), encoding="utf-8")
            args = SimpleNamespace(input=path, batch="test", section=1, scene=1)
            loc.insert("0", args)
            loc.insert("0", args)
            assert loc.targets("0") == {key:valid}
            # A retried batch counts once. Nameplates and choices do not advance dialogue.
            other = next(r for r in source if r["kind"] == "speaker")
            loc.save(loc.LOC/"translations/0/name.json",
                     [{"id":other["id"], "ja":other["ja"], "en":"Test"}])
            def refresh():
                saved = loc.targets("0")
                loc.record_dialogue("0", loc.checked(source, saved), saved, 1)
            refresh()
            ledger = loc.LOC/"PROGRESS.json"
            snapshot = ledger.read_bytes()
            counts = loc.read(ledger)["chapters"]["0"]["scenarios"]["1"]
            assert counts["completed"] == 1
            assert counts["total"] == sum(r["kind"] in ("spoken","narration") for r in source)
            refresh()
            assert ledger.read_bytes() == snapshot
            loc.save(loc.LOC/"translations/0/test.json", [valid | {"ja":"stale"}])
            rejected(refresh)
            assert ledger.read_bytes() == snapshot
    finally:
        loc.LOC = original
    print("PASS validation, repeat insertion, dialogue-only counts and last validated checkpoint.")


if __name__ == "__main__":
    main()
