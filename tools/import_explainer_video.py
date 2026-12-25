#!/usr/bin/env python3
"""Turn the styles of doorlessai/explainer-video (MIT) into Studio style guides.

    python3 -I tools/import_explainer_video.py /path/to/explainer-video

Reads each styles/<id>/style.json and STYLE.md from a checkout of that repository and writes one
skill folder per style to packs/explainer-video/, plus a craft note and the licence, then zips the
folder as packs/explainer-video.zip, which the app carries and adds to the library on first run.

The repository is only read. Nothing in it is run. Its Three.js templates, scripts and media are
not copied: the Studio draws in 2D, so each style is kept as written guidance for Claude.
"""
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "packs" / "explainer-video"
PREFIX = "xv-"

NOTE = """> From the explainer-video collection by Crazy Mei (MIT licence), style `{id}`, group "{station}".
> The original is a Three.js / WebGL template for another tool. In the Studio this page is
> guidance only: build the same look and story as a 2D canvas scene with the Studio runtime.
> Suggest depth with layering, scale, parallax and shading instead of real 3D. Ignore file names,
> helper functions, render commands and audio cues that belong to the original project, and
> design for the frame size the Studio gives you."""


def one_line(text, limit=400):
    text = re.sub(r"\s+", " ", str(text)).strip().strip("\"'")
    text = text.replace(": ", " - ").replace("#", "")
    return text[:limit].rstrip()


def write_skill(folder, name, title, description, kind, body):
    folder.mkdir(parents=True, exist_ok=True)
    front = (
        f"---\nname: {name}\ndescription: {one_line(description)}\nlicense: MIT\n"
        f"metadata:\n  studio-kind: {kind}\n  studio-title: {one_line(title, 80)}\n"
        f"  source: doorlessai/explainer-video\n---\n\n"
    )
    (folder / "SKILL.md").write_text(front + body.strip() + "\n", encoding="utf-8")


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    repo = Path(sys.argv[1]).resolve()
    styles = sorted(p for p in (repo / "styles").iterdir() if (p / "style.json").is_file() and (p / "STYLE.md").is_file())
    if not styles:
        sys.exit("No styles found: is this a checkout of doorlessai/explainer-video?")
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    count = 0
    previews = []
    for folder in styles:
        meta = json.loads((folder / "style.json").read_text(encoding="utf-8"))
        sid = str(meta.get("id") or folder.name)
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,60}", sid):
            print("skipped (unexpected id):", folder.name)
            continue
        title = meta.get("titleEn") or sid
        station = meta.get("stationTitleEn") or "Explainer video"
        best = [one_line(b, 90) for b in meta.get("bestForEn") or []]
        tagline = one_line(meta.get("taglineEn") or title, 220)
        description = f"{station} - {tagline}" + (f" Use for {'; '.join(best)}." if best else "")
        palette = " ".join(f"`{c}`" for c in meta.get("palette") or [] if re.fullmatch(r"#[0-9A-Fa-f]{3,8}", str(c)))
        text = (folder / "STYLE.md").read_text(encoding="utf-8")
        text = re.sub(r"\A\s*#\s+.*\n", "", text, count=1)  # the page gets its own heading below
        facts = [f"**Group:** {station}"]
        if palette:
            facts.append(f"**Palette:** {palette}")
        if best:
            facts.append("**Best for:** " + "; ".join(best))
        if meta.get("demoTitleEn"):
            facts.append(f"**Demo film in the collection:** {one_line(meta['demoTitleEn'], 120)}")
        body = f"# {one_line(title, 80)}\n\n{NOTE.format(id=sid, station=station)}\n\n" + "\n\n".join(facts) + "\n\n" + text
        write_skill(OUT / f"{PREFIX}{sid}", f"{PREFIX}{sid}", title, description, "style", body)
        count += 1
        # What the generated preview sample of this style is drawn from.
        previews.append({
            "id": sid, "title": one_line(title, 80), "station": str(meta.get("station") or "")[:2], "group": one_line(station, 60),
            "tagline": tagline, "best": best[:3],
            "palette": [c for c in meta.get("palette") or [] if re.fullmatch(r"#[0-9A-Fa-f]{6}", str(c))][:6],
        })

    refs = repo / "skills" / "explainer-video" / "references"
    notes = [refs / "retention-hooks.md", refs / "director-playbook.md"]
    if all(n.is_file() for n in notes):
        body = (
            "# Explainer video director's notes\n\n"
            "> From the explainer-video collection by Crazy Mei (MIT licence). Written for that project's own\n"
            "> tools: read it for the ideas about hooks, pacing and staging, and ignore its helper names,\n"
            "> commands and file paths. The Studio runtime skill decides how a scene is written.\n\n"
            + "\n\n".join(n.read_text(encoding="utf-8") for n in notes)
        )
        write_skill(OUT / f"{PREFIX}director-notes", f"{PREFIX}director-notes", "Explainer video director's notes",
                    "Hooks for the first three seconds, ways to turn an idea into motion, pacing and staging rules for explainer shorts. From the explainer-video collection.",
                    "knowledge", body)
        count += 1

    data = ROOT / "ui" / "samples" / "xv" / "data.js"
    data.parent.mkdir(parents=True, exist_ok=True)
    data.write_text(
        "// Made by tools/import_explainer_video.py from doorlessai/explainer-video (MIT). One entry per style:\n"
        "// what its generated preview sample shows. Do not edit by hand.\n"
        "export const XV = " + json.dumps(previews, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")

    licence = (repo / "LICENSE").read_text(encoding="utf-8")
    (OUT / "LICENSE-explainer-video.txt").write_text(
        "The style guides in this folder are adapted from https://github.com/doorlessai/explainer-video\n"
        "and are used under its licence, reproduced here.\n\n" + licence, encoding="utf-8")

    archive = OUT.parent / "explainer-video.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in sorted(OUT.rglob("*")):
            if path.is_file():
                info = zipfile.ZipInfo(str(Path("explainer-video") / path.relative_to(OUT)), date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, path.read_bytes())
    print(f"{count} skills written to {OUT}, {archive.stat().st_size} bytes in {archive.name}")


if __name__ == "__main__":
    main()
