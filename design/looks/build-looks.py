#!/usr/bin/env python3
"""
Turns design/looks/palettes-*.txt (one hand-written palette per line) into
cloud/src/filter/looks-more.ts. Each look also gets a build of its own (frame, fill, text, beams,
map icons, label sizes, alert sounds), picked so that it differs from every other look the way
cloud/test/look-distinct.test.ts asks. The pick is seeded by the look's id, so adding a palette at
the end never changes the looks before it.

  python3 design/looks/build-looks.py <existing.json>

existing.json: the looks already in template.ts (id, ink, paper, hues, form, solidTop, sizes, S, A,
minimal), dumped from TEMPLATES before the new ones are added.
"""
import glob, hashlib, json, math, os, random, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "cloud", "src", "filter", "looks-more.ts")
SIZES = {"even": [45, 42, 39, 36, 33, 30], "steep": [45, 40, 35, 31, 28, 26], "big": [45, 45, 44, 42, 40, 38],
         "compact": [41, 38, 36, 34, 32, 30], "tall": [45, 44, 42, 40, 37, 34], "gentle": [44, 41, 38, 35, 32, 29]}
KEY = ["currency", "unique", "map", "gem", "gear"]
rgb = lambda h: [int(h[i:i + 2], 16) for i in (0, 2, 4)]
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

def colour_dist(a, b):
    return (dist(a["ink"], b["ink"]) + dist(a["paper"], b["paper"]) + sum(dist(a["hues"][k], b["hues"][k]) for k in KEY)) / (2 + len(KEY))

def shape_dist(a, b):
    fa, fb = a["form"], b["form"]
    n = sum(1 for k in ("frame", "fill", "text", "beams", "icons") if fa[k] != fb[k])
    n += a["solidTop"] != b["solidTop"]
    n += a["sizes"] != b["sizes"]
    n += a["S"] != b["S"] or a["A"] != b["A"]
    n += a["minimal"] != b["minimal"]
    n += sum(1 for k in ("flare", "ghost", "value", "grow") if bool(fa.get(k)) != bool(fb.get(k)))
    n += json.dumps(fa.get("mark")) != json.dumps(fb.get("mark"))
    return n

def ok(a, b):
    s, c = shape_dist(a, b), colour_dist(a, b)
    return s >= 3 or (s >= 2 and c >= 40) or (s >= 1 and c >= 120)

def candidate(rng, tags):
    quiet, loud, minimal, sharp = "quiet" in tags, "loud" in tags, "minimal" in tags, "sharp" in tags
    frame = rng.choice(["none", "top"] if quiet or minimal else ["bold", "full"] if loud or sharp else ["full", "bold", "none", "top"])
    fill = rng.choice(["glass", "ink", "tinted"] if quiet or minimal else ["solid", "tinted", "glass"] if loud else ["tinted", "solid", "glass", "ink"])
    text = rng.choice(["hue", "hue", "plain"])
    beams = "top" if quiet else "wide" if loud else rng.choice(["normal", "normal", "top", "wide"])
    icons = rng.choice(["dot", "rank"] if minimal else ["kind", "kind", "rank", "dot"])
    size = rng.choice(["gentle", "compact", "even"] if quiet else ["tall", "big", "steep"] if loud else list(SIZES))
    form = {"frame": frame, "fill": fill, "text": text, "beams": beams, "icons": icons}
    if not quiet and rng.random() < 0.3: form["flare"] = True
    if not loud and rng.random() < 0.2: form["ghost"] = True
    s, a, b = rng.sample([str(i) for i in range(1, 17)], 3)
    vols = (220, 150, 0) if quiet else (300, 300, 220) if loud else (300, 240, 140)
    by = rng.sample([str(i) for i in range(1, 17) if str(i) not in (s, a)], 3)
    return {"form": form, "size": size, "sizes": SIZES[size], "solidTop": fill != "ink" and rng.random() < 0.6, "S": s, "A": a, "B": b, "vols": vols, "by": by,
            "tint": rng.choice([0.15, 0.25, 0.3, 0.4])}

def main():
    existing = json.load(open(sys.argv[1]))
    for e in existing:
        e["ink"], e["paper"] = e["ink"][:3], e["paper"][:3]
        e["hues"] = {k: v[:3] for k, v in e["hues"].items()}
    done, rows, family = list(existing), [], None
    for path in sorted(glob.glob(os.path.join(HERE, "palettes-*.txt"))):
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if line.startswith("# family "):
                family = line.split()[2].rstrip(":")
            if not line or line.startswith("#"): continue
            pid, name, tagline, ink, paper, cur, uni, mp, gem, gear, tags = line.split("|")
            tags = tags.split(",")
            base = {"id": pid, "ink": rgb(ink), "paper": rgb(paper), "hues": dict(zip(KEY, map(rgb, (cur, uni, mp, gem, gear)))), "minimal": "minimal" in tags}
            rng = random.Random(int(hashlib.sha256(pid.encode()).hexdigest()[:12], 16))
            best = None
            for _ in range(3000):
                c = {**base, **candidate(rng, tags)}
                if not all(ok(c, d) for d in done): continue
                score = min(shape_dist(c, d) for d in done)
                if not best or score > best[0]: best = (score, c)
                if score >= 4: break
            if not best: sys.exit(f"no build fits {pid}")
            c = best[1]
            done.append(c)
            f = c["form"]
            spec = " ".join(f[k] for k in ("frame", "fill", "text", "beams", "icons")) + (" flare" if f.get("flare") else "") + (" ghost" if f.get("ghost") else "")
            sounds = f'{c["S"]} {c["A"]} {c["B"] if c["vols"][2] else "-"} {c["vols"][0]} {c["vols"][1]} {c["vols"][2]} {" ".join(c["by"])}'
            rows.append([pid, name, family, tagline, ink, paper, cur, uni, mp, gem, gear, ",".join(tags), spec, c["size"], 1 if c["solidTop"] else 0, c["tint"], sounds])
    with open(OUT, "w", encoding="utf-8") as o:
        o.write("/**\n * More looks, made by poe2filters.com: original palettes, one per line, each with a build of its own.\n"
                " * GENERATED by design/looks/build-looks.py from design/looks/palettes-*.txt. Edit those, not this file.\n"
                " * Row: id, name, family, tagline, ink, paper, currency, unique, map, gem, gear (hex), tags,\n"
                " * form (frame fill text beams icons [flare] [ghost]), size profile, solid top, tint,\n"
                " * sounds (S A B volS volA volB, then the alerts for uniques, maps and fragments).\n */\n"
                "export type MoreLookRow = [string, string, string, string, string, string, string, string, string, string, string, string, string, string, 0 | 1, number, string];\n\n"
                "export const MORE_LOOK_ROWS: MoreLookRow[] = [\n")
        for r in rows:
            o.write("  " + json.dumps(r, ensure_ascii=False) + ",\n")
        o.write("];\n")
    print(len(rows), "looks written")

main()
