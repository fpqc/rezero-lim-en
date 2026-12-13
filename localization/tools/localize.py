"""Release-backed inventory and sparse English overlays. Run with --help."""
import argparse
import collections
import hashlib
import xml.etree.ElementTree as ET
from functools import cache
import json
import re
import subprocess
from time import monotonic
from pathlib import Path
from reporting import report

ROOT = Path(__file__).resolve().parents[2]
LOC = ROOT / "localization"
PUBLIC = ROOT / "viewer/public"
DATA = PUBLIC / "data"
JP = re.compile(r"[\u3041-\u3096\u309d-\u309f\u30a1-\u30fa\u30fc-\u30ff\uff66-\uff9f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U0003134f々〆]")
ORDER = [0, 919, *range(1, 10), *range(910, 919), 920]


def read(path):
    return json.loads(path.read_bytes())


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    data = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode()
    if not path.exists() or path.read_bytes() != data:
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_bytes(data)
        tmp.replace(path)


def fields(obj, keys, path, prefix, category=None):
    for key in keys:
        value = obj.get(key)
        if isinstance(value, str) and value.strip():
            yield (prefix + "/" + key, path + [key], value, category or key)


def walk(obj, path=()):
    if isinstance(obj, dict):
        for key, value in obj.items():
            yield from walk(value, (*path, key))
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            yield from walk(value, (*path, i))
    elif isinstance(obj, str) and obj.strip():
        yield path, obj


def rows(chapter, section=None, scene=None):
    """Yield stable editorial IDs, runtime resource coordinates and scene context."""
    idx = read(DATA / "index.json")
    prog = read(DATA / "progression.json")
    def emit(file, items, sid=None, sc=None, route=None, speaker=None, follows=None):
        for key, path, ja, kind in items:
            yield dict(id=key, ja=ja, kind=kind, section=sid, scene=sc, route=route,
                       speaker=speaker, next=follows, file=file, path=path)

    if chapter == "shared":
        for name, keys in [("ui/text.json", None), ("data/gallery.json", {"name"}),
                           ("data/card_voices.json", {"n"}), ("data/home_voices.json", {"t"})]:
            for path, val in walk(read(PUBLIC/name)):
                if keys is None or path[-1] in keys:
                    yield from emit(name, [("/".join(map(str,(name,*path))), path, val, name)])
        for p in sorted((PUBLIC/"ui/prefabs").glob("*.json")):
            file = p.relative_to(PUBLIC).as_posix()
            for path, val in walk(read(p)):
                if path[-1] == "m_text":
                    yield from emit(file, [("/".join(map(str,(file,*path))), path, val, "prefab")])
        chars = json.loads(subprocess.check_output(["node","--input-type=module","-e",
            "import {CHARACTERS} from './viewer/src/shell/characters.js';console.log(JSON.stringify(CHARACTERS))"], cwd=ROOT))
        for i, c in enumerate(chars):
            for path, val in walk(c):
                if path[0] in ("name","initial","outfit","quote","tapLines","greetLines"):
                    yield from emit("characters", [("/".join(map(str,("character",c["id"],*path))), [i,*path],val,"home character")])
        seen = set()
        for f in sorted((ROOT/"viewer/src").rglob("*.js")):
            for m in re.finditer(r'\b(?:ui|uiLabel)\(("(?:[^"\\]|\\.)*")', f.read_text(encoding="utf-8")):
                source = json.loads(m[1])
                if source not in seen:
                    seen.add(source)
                    yield from emit("labels", [("label/"+source,[source],source,"code label")])
        return

    ci,ch = next((i,c) for i,c in enumerate(idx) if c["id"] == int(chapter))
    index = "data/index.json"
    last_update = monotonic()
    if section is None and scene is None:
        yield from emit(index, fields(ch,["name","title"],[ci],"chapter/"+chapter))
    for si,s in enumerate(ch["sections"]):
        sid = s["id"]
        if not s["playable"] or (section is not None and sid != section):
            continue
        if monotonic() - last_update >= 10:
            report(f"Reading chapter {chapter}, scenario {sid} ({si+1}/{len(ch['sections'])} indexed sections)")
            last_update = monotonic()
        base = [ci,"sections",si]
        prefix = "section/"+str(sid)
        routes = {v["num"]:v.get("route") or s["route"] for v in s["scenes"]}
        if scene is None:
            yield from emit(index,fields(s,["name","route","summary"],base,prefix),sid,route=s["route"])
        for i,v in enumerate(s["scenes"]):
            if scene is None or scene == v["num"]:
                yield from emit(index,fields(v,["name","route"],base+["scenes",i],prefix+"/scene/"+str(v["num"])),sid,v["num"],routes[v["num"]])
        file = "data/scenario/"+s["file"]
        for i,line in enumerate(read(PUBLIC/file)):
            sc = line.get("_src",{}).get("scene")
            if scene is not None and sc != scene:
                continue
            root = prefix+"/line/"+str(line["scenario_id"])
            who = line["msg_character"]
            branches = line["branch_list"]
            nxt = [[t["next_scenario_id"] for t in b["transition_list"]] for b in branches]
            context = (sid,sc,routes.get(sc,s["route"]),who,nxt)
            yield from emit(file,fields(line,["msg_text"],[i],root,"spoken" if who else "narration"),*context)
            yield from emit(file,fields(line,["msg_character"],[i],root,"speaker"),*context)
            for j,b in enumerate(branches):
                yield from emit(file,fields(b,["msg_quote_subject","msg_quote"],[i,"branch_list",j],root+"/option/"+str(j)),*context)
        if scene is not None:
            continue
        if s["videos"]:
            vf = file.replace(".json",".videos.json")
            for i,v in enumerate(read(PUBLIC/vf)):
                for j,c in enumerate(v["command_list"]):
                    yield from emit(vf,fields(c,["serif","speaker"],[i,"command_list",j],
                        prefix+"/clip/"+v["name"]+"/"+str(j)),sid,route=s["route"])
        for group, data in [("sections",{str(sid):prog["sections"].get(str(sid),{})}),
                            ("keys",{k:v for k,v in prog["keys"].items() if v["section"]==sid})]:
            for path,val in walk(data):
                if path[-1] in ("name","how","text"):
                    p = [group,*path]
                    yield from emit("data/progression.json",[("/".join(map(str,p)),p,val,"progression")],sid)
    if section is None and scene is None:
        for path,val in walk(prog["chapters"].get(chapter,{})):
            if path[-1] in ("text","name","how"):
                p = ["chapters",chapter,*path]
                yield from emit("data/progression.json",[("/".join(map(str,p)),p,val,"progression")])


def targets(ch):
    all_rows = {}
    for path in sorted((LOC/"translations"/ch).glob("*.json")):
        for r in read(path):
            if r["id"] in all_rows:
                raise ValueError(f"Duplicate translation {r['id']} in {path.name}")
            all_rows[r["id"]] = r
    return all_rows


@cache
def font_coverage():
    fonts = sorted((PUBLIC/"fonts").glob("*.fnt"))
    if len(fonts) != 3:
        raise ValueError("Restore the three v1.2 viewer bitmap fonts before validation")
    return set.intersection(*[{int(v.get("id")) for v in ET.parse(f).findall(".//char")} for f in fonts])


def checked(source, target, complete=False):
    known = {}
    for row in source:
        key = row["id"]
        if key in known:
            raise ValueError(f"Duplicate source key {key}")
        known[key] = row
    for key,t in target.items():
        r = known.get(key)
        if not r or r["ja"] != t["ja"]:
            raise ValueError(f"Stale source or unknown ID {key}")
        en = t["en"]
        if not isinstance(en,str) or not en.strip():
            raise ValueError(f"Empty translation {key}")
        missing = {c for c in en if c != "\n" and ord(c) not in font_coverage()}
        if missing:
            raise ValueError(f"Missing font glyphs {sorted(missing)} in {key}")
        tags = r"</?[a-zA-Z][^>]*>"
        if re.findall(tags,en) != re.findall(tags,r["ja"]):
            raise ValueError(f"Changed markup sequence {key}")
        tokens = r"\{\d+\}|\[♪\]"
        if sorted(re.findall(tokens,en)) != sorted(re.findall(tokens,r["ja"])):
            raise ValueError(f"Changed controls or placeholders {key}")
        if re.search(r"[\x00-\x08\x0b-\x1f]",en):
            raise ValueError(f"Unexpected control character {key}")
    if complete and (missing := known.keys()-target.keys()):
        raise ValueError(f"{len(missing)} missing, first: {min(missing)}")
    return known


def stats(records):
    strings = [r["ja"] for r in records]
    chars = sum(map(len,strings))
    return dict(entries=len(strings),codepoints=chars,japanese=sum(len(JP.findall(v)) for v in strings),
                unique=len(set(strings)),spoken=sum(r["kind"]=="spoken" for r in records),
                narration=sum(r["kind"]=="narration" for r in records),
                words_est=(chars*45+50)//100,tokens_est=(chars*60+50)//100)


def update_sections(sections, known, targets):
    translated = collections.Counter(known[k]["section"] for k in targets)
    for s in sections:
        n = translated[s["section"]]
        s["translated"] = n
        s["status"] = ("excluded" if not s["playable"] else "translated" if n==s["entries"]
                       else "partial" if n else "pending")
        s.setdefault("review","pending" if s["playable"] else "excluded")


def inventory():
    manifest = LOC/"MANIFEST.json"
    old = read(manifest) if manifest.exists() else {}
    state = {c["id"]:c for c in old.get("chapters",[])}
    idx = {c["id"]:c for c in read(DATA/"index.json")}
    summary, corpus, bodies = [],[],[]
    for ch in [*map(str,ORDER),"shared"]:
        report(f"Inventory: counting {ch}")
        items = list(rows(ch))
        t = targets(ch)
        checked(items,t)
        corpus.extend(items)
        bodies.extend(r for r in items if r["kind"] in ("spoken","narration"))
        prev = state.get(ch,{})
        info = dict(id=ch,title=idx[int(ch)]["name"] if ch!="shared" else "Interface, home and gallery",
                    status=unit_status(len(t),len(items)),review=prev.get("review","pending"),
                    translated=len(t),dependencies=["upstream v1.2 viewer/public"],
                    **stats(items))
        if ch!="shared":
            secs = []
            by_section = collections.defaultdict(list)
            for row in items: by_section[row["section"]].append(row)
            for s in idx[int(ch)]["sections"]:
                subset = by_section[s["id"]]
                scenes = collections.defaultdict(list)
                for r in subset:
                    if r["scene"] is not None: scenes[r["scene"]].append(r)
                secs.append(dict(section=s["id"],file=s["file"],playable=s["playable"],next=s["next"],
                                 scenes={str(i):stats(v) for i,v in sorted(scenes.items())}, **stats(subset)))
            path = LOC/"inventory"/(ch+".json")
            reviews = {s["section"]:s.get("review") for s in read(path)} if path.exists() else {}
            for s in secs:
                if reviews.get(s["section"]): s["review"] = reviews[s["section"]]
            update_sections(secs,{r["id"]:r for r in items},t)
            save(path,secs)
            info.update(playable=sum(s["playable"] for s in secs),sections=len(secs),inventory=f"inventory/{ch}.json")
        summary.append(info)
    def cross(rs):
        sections,routes = collections.defaultdict(set),collections.defaultdict(set)
        for r in rs:
            if r["section"] is not None:
                sections[r["ja"]].add(r["section"])
                if r["route"]: routes[r["ja"]].add(r["route"])
        return dict(across_sections=sum(len(v)>1 for v in sections.values()),
                    across_route_labels=sum(len(v)>1 for v in routes.values()))
    save(manifest,dict(revision="5810098921118e21dc15d13cf8ea0ff382316eb4",release="v1.2",
         order=ORDER,excluded={"chapter_0_unplayable_sections":41,"developer_calibration_sections":10},
         release_url="https://github.com/Kumiko7/rezelos-port/releases/tag/v1.2",totals=stats(corpus),bodies=stats(bodies),duplicates=cross(corpus),body_duplicates=cross(bodies),
         categories={k:stats([r for r in corpus if r["kind"]==k]) for k in sorted({r["kind"] for r in corpus})},
         chapters=summary))


def insert(ch,args):
    if not args.input or not re.fullmatch(r"[a-zA-Z0-9_-]+", args.batch or ""):
        raise ValueError("insert requires --input and a plain --batch name")
    path = LOC/"translations"/ch/(args.batch+".json")
    old = {r["id"]:r for r in read(path)} if path.exists() else {}
    existing = targets(ch)
    edit = {}
    for line in args.input.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip(): continue
        r = json.loads(line)
        if not r.get("en"): continue
        k = r["id"]
        value = {field:r[field] for field in ("id","ja","en")}
        if k in edit: raise ValueError(f"Repeated input ID {k}")
        if k in existing and k not in old:
            if existing[k] == value: continue
            raise ValueError(f"Edit {k} in its owning batch")
        edit[k] = value
    checked(rows(ch,args.section,args.scene),edit)
    result = old | edit
    checked(rows(ch),result)
    save(path,[result[k] for k in sorted(result)])


def unit_status(n, total):
    return "translated" if n==total else "partial" if n else "pending"


def coverage():
    manifest = read(LOC/"MANIFEST.json")
    report = []
    for unit in manifest["chapters"]:
        ch = unit["id"]
        t = targets(ch)
        if t:
            known = checked(rows(ch), t)
            if len(known) != unit["entries"]:
                raise ValueError(f"Inventory mismatch for {ch}")
        report.append(coverage_row(ch, len(t), unit["entries"]))
    return {"units": report, "total": coverage_row("all", sum(x["translated"] for x in report),
                                                   sum(x["total"] for x in report))}


def coverage_row(ch, count, total):
    return dict(id=ch, translated=count, fallback=total-count, total=total,
                percent=round(100*count/total, 4) if total else 100,
                status=unit_status(count,total))


def record_dialogue(ch, known, saved, section=None):
    """Record validated body fields only. A retry replaces the same snapshot."""
    if ch == "shared":
        return
    scenarios = {}
    for key, row in known.items():
        if row["kind"] not in ("spoken", "narration"):
            continue
        sid = str(row["section"])
        counts = scenarios.setdefault(sid, {"completed": 0, "total": 0})
        counts["total"] += 1
        counts["completed"] += int(key in saved)
    # Include playable sections containing only cues or metadata.
    for row in known.values():
        if row["section"] is not None:
            scenarios.setdefault(str(row["section"]), {"completed": 0, "total": 0})
    if section is not None and str(section) not in scenarios:
        raise ValueError(f"Unknown playable scenario {section} in chapter {ch}")
    chapter = {k: sum(s[k] for s in scenarios.values()) for k in ("completed", "total")}
    for counts in [chapter, *scenarios.values()]:
        counts["percent"] = round(100 * counts["completed"] / counts["total"], 2) if counts["total"] else None
    path = LOC/"PROGRESS.json"
    ledger = read(path) if path.exists() else {"unit": "nonempty msg_text", "active": None, "chapters": {}}
    ledger["chapters"][ch] = {**chapter, "scenarios": scenarios}
    if section is not None:
        ledger["active"] = {"chapter": ch, "scenario": section}
    save(path, ledger)
    if section is not None:
        sc = scenarios[str(section)]
        pct = f"{sc['percent']:.2f}%" if sc["total"] else "no dialogue"
        report(f"Chapter {ch}, scenario {section}: {sc['completed']}/{sc['total']} dialogue entries ({pct}); "
               f"chapter {chapter['completed']}/{chapter['total']}")


def file_hash(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def publish(ch, *, incremental=False, complete=False, section=None):
    folder = PUBLIC/"locale-en"
    index_file = folder/"index.json"
    index = read(index_file) if index_file.exists() else {}
    t = targets(ch)
    signature = hashlib.sha256(json.dumps(t, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    previous = index.get(ch, {})
    paths = {kind:folder/kind/(ch+".json") for kind in ("meta","story")}
    if incremental and not t and not previous:
        return
    if incremental and previous.get("source") == signature:
        actual = {kind:file_hash(path) for kind,path in paths.items() if path.is_file()}
        if previous == {"source":signature, **actual}:
            return
    known = checked(rows(ch), t, complete)
    record_dialogue(ch, known, t, section)
    packs = {"meta":{}, "story":{}}
    for key,value in sorted(t.items()):
        r = known[key]
        kind = "story" if r["file"].startswith("data/scenario/") else "meta"
        node = packs[kind].setdefault(r["file"],{})
        for part in r["path"][:-1]:
            node = node.setdefault(str(part),{})
        node[str(r["path"][-1])] = [r["ja"],value["en"]]
    receipt = {"source":signature}
    for kind,path in paths.items():
        if packs[kind]:
            save(path,packs[kind])
            receipt[kind] = file_hash(path)
    if t:
        index[ch] = receipt
    else:
        index.pop(ch,None)
    manifest_file = LOC/"MANIFEST.json"
    manifest = read(manifest_file)
    entry = next(x for x in manifest["chapters"] if x["id"]==ch)
    entry.update(translated=len(t),status=unit_status(len(t),len(known)))
    if ch!="shared":
        section_path = LOC/entry["inventory"]
        sections = read(section_path)
        update_sections(sections,known,t)
        save(section_path,sections)
    save(manifest_file,manifest)
    save(index_file,dict(sorted(index.items())))
    for kind,path in paths.items():
        if not packs[kind]:
            path.unlink(missing_ok=True)


def build():
    for ch in [*map(str,ORDER),"shared"]:
        publish(ch,incremental=True)
    viewer = ROOT/"viewer"
    inputs = [viewer/name for name in ("index.html","vite.config.js","package.json","package-lock.json")]
    inputs.extend(sorted(p for p in (viewer/"src").rglob("*") if p.is_file()))
    signature = {p.relative_to(viewer).as_posix():file_hash(p) for p in inputs}
    receipt = ROOT/".release/engine-build.json"
    cached = read(receipt) if receipt.exists() else {}
    outputs = cached.get("outputs", {})
    if cached.get("inputs")==signature and outputs and all(
            (viewer/path).is_file() and file_hash(viewer/path)==digest for path,digest in outputs.items()):
        print("Runtime packs ready. Reused the viewer build.")
        return
    report("Building viewer engine")
    subprocess.run(["node","node_modules/vite/bin/vite.js","build"], cwd=viewer, check=True)
    outputs = {p.relative_to(viewer).as_posix():file_hash(p) for p in sorted((viewer/"dist").rglob("*")) if p.is_file()}
    save(receipt,{"inputs":signature, "outputs":outputs})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices=["progress","coverage","build","inventory","extract","validate","compile","match","insert"])
    parser.add_argument("chapter",nargs="?")
    parser.add_argument("--section",type=int)
    parser.add_argument("--scene",type=int)
    parser.add_argument("--complete",action="store_true")
    parser.add_argument("--input",type=Path,help="Edited UTF-8 extraction in JSONL format")
    parser.add_argument("--batch",help="New or existing batch basename")
    parser.add_argument("--pending",action="store_true",help="Extract only IDs without a saved target")
    parser.add_argument("--suggest-names",action="store_true",help="Prefill recognized speaker labels from the glossary")
    parser.add_argument("--text",help="Exact Japanese translation-memory lookup")
    args = parser.parse_args()
    if args.action=="build":
        return build()
    if args.action=="coverage":
        print(json.dumps(coverage(),ensure_ascii=False,indent=2))
        return
    if args.action=="inventory":
        return inventory()
    if args.action=="match":
        for p in sorted((LOC/"translations").glob("*/*.json")):
            for t in read(p):
                if t["ja"]==args.text: print(json.dumps(t,ensure_ascii=False))
        return
    ch = args.chapter
    if ch not in [*map(str,ORDER),"shared"]:
        parser.error("supply a chapter ID or shared")
    if args.action=="progress":
        if args.section is None or ch=="shared":
            parser.error("progress requires a story chapter and --section SCENARIO_ID")
        saved = targets(ch)
        record_dialogue(ch, checked(rows(ch), saved), saved, args.section)
        return
    if args.action=="extract":
        t = targets(ch)
        terms = read(LOC/"GLOSSARY.json")["terms"] if args.suggest_names else {}
        for r in rows(ch,args.section,args.scene):
            if args.pending and r["id"] in t:
                continue
            term = terms.get(r["ja"],{})
            suggestion = term.get("en","") if r["kind"]=="speaker" and term.get("category")=="name" else ""
            print(json.dumps({k:v for k,v in r.items() if k not in ("file","path")} |
                             {"en":t.get(r["id"],{}).get("en",suggestion)},ensure_ascii=False))
        return
    if args.action=="validate" and args.section is not None:
        checked(rows(ch),targets(ch))
        batch = {r["id"]:r for r in rows(ch,args.section,args.scene)}
        if not batch: parser.error("empty batch")
        checked(batch.values(),{k:v for k,v in targets(ch).items() if k in batch},args.complete)
        return
    if args.action == "insert":
        insert(ch,args)
        return publish(ch, section=args.section)
    if args.action=="compile":
        return publish(ch, complete=args.complete, section=args.section)
    checked(rows(ch),targets(ch),args.complete)


if __name__=="__main__":
    main()
