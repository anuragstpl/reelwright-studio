#!/usr/bin/env python3
"""Index SKILL.md files from sparse-cloned repos into a catalog.

usage: python3 -I tools/index_skills.py <repos-dir> <out-json>

<repos-dir> holds one sparse clone per repository, made by tools/clone_skill_repos.sh
from tools/skill-repos.txt.

Everything read from the repos is treated as data: only the frontmatter
`name`, `description` and `license` values are kept (descriptions truncated),
plus file listings taken from the git tree.
"""
import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict

REPOS_DIR, OUT = sys.argv[1], sys.argv[2]

# Order = priority when the same skill appears in several repos (originals first,
# aggregators last).
PRIORITY = [
    "anthropics/skills", "remotion-dev/skills", "heygen-com/hyperframes", "heygen-com/skills",
    "elevenlabs/skills", "openai/skills", "google-gemini/gemini-skills", "google-labs-code/stitch-skills",
    "runwayml/skills", "black-forest-labs/skills", "higgsfield-ai/skills", "fal-ai-community/skills",
    "veniceai/skills", "MiniMax-AI/skills", "huggingface/skills", "vercel-labs/agent-skills",
    "inference-sh/skills", "vargHQ/skills", "samuraigpt/generative-media-skills",
    "digitalsamba/claude-code-video-toolkit", "Vincentwei1021/video-shotcraft", "petergyang/video-short",
    "agricidaniel/claude-video", "op7418/Youtube-clipper-skill", "bidah/skill-set",
    "jjenglert1/remotion-claude-video", "gitroomhq/agent-media",
    "adithya-s-k/manim_skill", "Yusuke710/manim-skill", "awesome-skills/manim-skill",
    "iart-ai/manim-skills", "HarleyCoops/Math-To-Manim",
    "vyralcontent/content-skills", "blotato/contentskills", "coreyhaines31/marketingskills",
    "thatrebeccarae/claude-marketing",
    "Leonxlnx/taste-skill", "nextlevelbuilder/ui-ux-pro-max-skill", "zarazhangrui/frontend-slides",
    "JimLiu/baoyu-skills", "obra/superpowers", "mrgoonie/claudekit-skills",
    "calesthio/openmontage", "NousResearch/hermes-agent", "skillcreatorai/Awesome-Agent-Skills",
    "first-fluke/oh-my-agent", "fradser/dotclaude", "npc-live/clawfirm", "wshobson/agents",
    "alirezarezvani/claude-skills", "ComposioHQ/awesome-claude-skills", "affaan-m/everything-claude-code",
    "davila7/claude-code-templates", "TerminalSkills/skills", "sickn33/antigravity-awesome-skills",
]

AGGREGATORS = {
    "calesthio/openmontage", "NousResearch/hermes-agent", "skillcreatorai/Awesome-Agent-Skills",
    "first-fluke/oh-my-agent", "fradser/dotclaude", "npc-live/clawfirm", "wshobson/agents",
    "alirezarezvani/claude-skills", "ComposioHQ/awesome-claude-skills", "affaan-m/everything-claude-code",
    "davila7/claude-code-templates", "TerminalSkills/skills", "sickn33/antigravity-awesome-skills",
    "mrgoonie/claudekit-skills",
}
OFFICIAL = {
    "anthropics/skills", "remotion-dev/skills", "heygen-com/hyperframes", "heygen-com/skills",
    "elevenlabs/skills", "openai/skills", "google-gemini/gemini-skills", "google-labs-code/stitch-skills",
    "runwayml/skills", "black-forest-labs/skills", "higgsfield-ai/skills", "fal-ai-community/skills",
    "veniceai/skills", "MiniMax-AI/skills", "huggingface/skills", "vercel-labs/agent-skills",
}
# Good starting points for making shorts (repo, skill name).
FEATURED = {
    ("remotion-dev/skills", "remotion-best-practices"), ("heygen-com/hyperframes", "hyperframes"),
    ("heygen-com/hyperframes", "motion-doctrine"), ("petergyang/video-short", "video-short"),
    ("vyralcontent/content-skills", "viral-hooks"), ("vyralcontent/content-skills", "viral-short-form"),
    ("vyralcontent/content-skills", "viral-youtube-shorts"), ("vyralcontent/content-skills", "viral-tiktok-content"),
    ("vyralcontent/content-skills", "viral-instagram-reels"), ("vyralcontent/content-skills", "viral-captions-and-ctas"),
    ("vyralcontent/content-skills", "viral-short-form-ideas"), ("blotato/contentskills", "viral-hooks"),
    ("anthropics/skills", "algorithmic-art"), ("anthropics/skills", "canvas-design"),
    ("anthropics/skills", "frontend-design"), ("anthropics/skills", "brand-guidelines"),
    ("Vincentwei1021/video-shotcraft", "video-shotcraft"),
    ("elevenlabs/skills", "text-to-speech"), ("elevenlabs/skills", "music"), ("elevenlabs/skills", "sound-effects"),
    ("adithya-s-k/manim_skill", "manimce-best-practices"), ("coreyhaines31/marketingskills", "video"),
    ("coreyhaines31/marketingskills", "social"), ("agricidaniel/claude-video", "claude-video-shorts"),
    ("digitalsamba/claude-code-video-toolkit", "remotion"), ("digitalsamba/claude-code-video-toolkit", "ffmpeg"),
}

# category -> (strong patterns, weak patterns). Strong hit in the name counts double.
RULES = {
    "video": (
        r"remotion|hyperframes|manim|\bffmpeg\b|short[- ]form|\bshorts?\b|\breels?\b|tiktok|"
        r"video|motion[- ]graphics?|motion design|storyboard|\bclips?\b|clipping|b-roll|"
        r"kinetic|lottie|after effects|\bveo\b|\bsora\b|kling|runway|seedance|lip[- ]?sync|"
        r"talking[- ]head|avatar video|screen record|animation|animated|subtitle|captions?\b|"
        r"\bgif\b|three\.?js|threejs|\bgsap\b|shader|webgl|p5\.?js|generative art|algorithmic art|"
        r"canvas",
        r"cinematic|scene|footage|timeline|keyframe|render|transition",
    ),
    "script": (
        r"viral|video script|script ?writ|scriptwrit|copywriting|storytelling|"
        r"content (strategy|idea|calendar|creat|engine)|ideation|headline|narrat|screenplay|"
        r"story (arc|structure|beats?)|brand voice|repurpos|hook (framework|formula|writing)|"
        r"\bhooks? (for|that)\b|opening hook|scroll[- ]stopping",
        r"\bcopy\b|persuasi|audience|engagement|retention|tone of voice|writing",
    ),
    "audio": (
        r"text[- ]to[- ]speech|\btts\b|voice[- ]?over|voiceover|elevenlabs|speech|\bmusic\b|"
        r"sound effects?|\bsfx\b|transcri|whisper|audio|podcast|dubbing|voice clon",
        r"\bvoice\b|sound",
    ),
    "image": (
        r"image[- ]generat|text[- ]to[- ]image|thumbnail|illustrat|\bflux\b|imagen|nano[- ]?banana|"
        r"dall-?e|midjourney|stable diffusion|upscal|background remov|image edit|photo|"
        r"comic|infographic|cover image|poster|\bsvg\b|icon",
        r"\bimage\b|visual|artwork",
    ),
    "design": (
        r"design taste|typograph|colou?r (palette|theory|system)|brand (guideline|identity|kit)|"
        r"visual design|design system|frontend[- ]design|ui[- /]?ux|art direction|"
        r"layout|aesthetic|motion principle",
        r"\bdesign\b|\bbrand\b|style guide",
    ),
    "social": (
        r"youtube|instagram|tiktok|social[- ]media|hashtag|\bseo\b|linkedin post|twitter|\bx post|"
        r"posting schedule|schedule posts?|content calendar|influencer|"
        r"channel (growth|audit|strategy)|youtube analytics|cross[- ]post|publish(ing)? to",
        r"\bpost\b|publish|growth|marketing",
    ),
}
CAT_ORDER = ["video", "script", "audio", "image", "design", "social"]

# Things a skill needs beyond plain instructions (shown as chips in the Studio).
NEEDS = {
    "node": r"remotion|hyperframes|\bnpx \S|\bnpm (i|install|run|exec)\b|\bbun (add|run|x|install)\b|\bpnpm (add|dlx|install)\b",
    "python": r"\bmanim\b|pip install|\bpython3? [\w./-]+\.py|\buv (run|pip|add|tool)\b|\bpipx\b",
    "ffmpeg": r"\bffmpeg\b",
    "api-key": r"API[_ ]KEY|api key|access token|_TOKEN\b",
    "browser": r"playwright|puppeteer",
}

# Dev-tooling noise that the keyword rules would otherwise pull in.
EXCLUDE = re.compile(
    r"kubernetes|terraform|\bsql\b|postgres|docker|\bci/cd\b|pull request|code review|"
    r"unit test|debugg|refactor|security (audit|review)|penetration|compliance|"
    r"\baws\b|\bazure\b|\bgcp\b|helm chart|microservice|database|backend|api design|"
    r"smart contract|solidity|blockchain|trading|\bstripe\b|invoice|accounting|"
    r"spreadsheet|\bexcel\b|\bpdf\b|docx|pptx|jira|linear|notion|salesforce|hubspot|"
    r"medical|clinical|bioinformat|genom|chemistr|legal|contract|"
    r"\brag\b|vector (db|database)|embedding|fine[- ]?tun|llm eval|prompt cach|mcp server|"
    r"canvas ?lms|\bgit\b|github action|web scrap|\bcrm\b|e-?commerce checkout|"
    r"ios |android |swiftui|kotlin|flutter|react native|unity|unreal|godot|game dev|"
    r"bash|shell script|pre-commit|git hook|react hook|agent keeps|claude code hook|"
    r"technical seo|schema\.org|crawl|search console|\bserp\b|core web vitals|next\.?js|"
    r"lighthouse|backlink|keyword research|featured snippet|answer[- ]engine|"
    r"makepad|gltf|glb|migrat|tailwind|shadcn|route behavior|token architecture|"
    r"pinned by digest|paid hosted|analytics tracking|landing page|cold email|pricing|"
    r"slides?\b|presentation|dashboard|admin panel|onboarding flow|e-?mail",
    re.I,
)
# ...but anything that clearly says video/shorts stays regardless.
KEEP = re.compile(
    r"remotion|hyperframes|manim|short[- ]form|\bshorts\b|\breels?\b|tiktok|video|"
    r"youtube|voice[- ]?over|subtitle|thumbnail|motion graphic|storyboard|viral|"
    r"canvas-design|visual art|algorithmic art|generative art",
    re.I,
)


def git(repo_dir, *args):
    return subprocess.run(["git", "-C", repo_dir, *args], capture_output=True, text=True).stdout


def frontmatter(text):
    """Tolerant frontmatter reader: returns dict of top-level scalar keys."""
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    if end < 0:
        return {}
    block = text[3:end]
    out, key, buf = {}, None, []

    def flush():
        if key is not None:
            val = " ".join(s.strip() for s in buf if s.strip())
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in "\"'":
                val = val[1:-1]
            out[key] = val

    for line in block.splitlines():
        m = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", line)
        if m and not line.startswith((" ", "\t")):
            flush()
            key, rest = m.group(1).lower(), m.group(2)
            buf = [] if rest.strip() in ("|", ">", "|-", ">-", "|+", ">+") else [rest]
        elif key is not None:
            buf.append(line)
    flush()
    return out


def clean(s, limit):
    s = re.sub(r"[\x00-\x1f\x7f]", " ", s or "")
    s = re.sub(r"<[^>]{0,200}>", " ", s)          # drop tags
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) > limit:
        s = s[: limit - 1].rsplit(" ", 1)[0].rstrip(",;:. ") + "…"
    return s


def repo_license(repo_dir):
    for fn in sorted(os.listdir(repo_dir)):
        if re.match(r"(?i)^(licen[sc]e|copying)(\.|$)", fn) and os.path.isfile(os.path.join(repo_dir, fn)):
            try:
                head = open(os.path.join(repo_dir, fn), encoding="utf-8", errors="replace").read(1500)
            except OSError:
                continue
            for pat, name in [
                (r"MIT License|Permission is hereby granted, free of charge", "MIT"),
                (r"Apache License\s+Version 2\.0", "Apache-2.0"),
                (r"GNU AFFERO GENERAL PUBLIC LICENSE", "AGPL-3.0"),
                (r"GNU GENERAL PUBLIC LICENSE\s+Version 3", "GPL-3.0"),
                (r"Mozilla Public License", "MPL-2.0"),
                (r"BSD 3-Clause", "BSD-3-Clause"),
                (r"Creative Commons Attribution-ShareAlike 4\.0|CC BY-SA 4\.0", "CC-BY-SA-4.0"),
                (r"Creative Commons Attribution 4\.0|CC BY 4\.0", "CC-BY-4.0"),
                (r"CC0|Creative Commons Zero", "CC0-1.0"),
                (r"ISC License", "ISC"),
                (r"The Unlicense|unlicense\.org", "Unlicense"),
            ]:
                if re.search(pat, head, re.I):
                    return name
            return "see repo"
    return "none stated"


def tidy_license(own, repo_lic):
    """A short licence label: the skill's own SPDX-like id when it has one, else the repository's."""
    own = clean(own, 60)
    if own and len(own) <= 24 and not re.search(r"terms|see |license\.txt|proprietary", own, re.I):
        return own
    if own and re.search(r"proprietary", own, re.I):
        return "Proprietary (see repo)"
    return repo_lic if repo_lic != "none stated" else ("See LICENSE.txt in the skill" if own else "No licence stated")


def classify(name, desc):
    text = f"{name} {desc}".lower()
    scores = {}
    for cat, (strong, weak) in RULES.items():
        s = 3 * len(set(re.findall(strong, text)))
        s += 4 if re.search(strong, name.lower().replace("-", " ")) else 0
        s += len(set(re.findall(weak, text)))
        scores[cat] = s
    best = max(CAT_ORDER, key=lambda c: (scores[c], -CAT_ORDER.index(c)))
    return (best, scores[best]) if scores[best] >= 6 else (None, scores[best])


def main():
    sources, skills, seen = [], [], {}
    stats = Counter()
    present = {d.replace("__", "/", 1): os.path.join(REPOS_DIR, d) for d in sorted(os.listdir(REPOS_DIR))}
    order = [r for r in PRIORITY if r in present] + [r for r in present if r not in PRIORITY]
    for repo in order:
        rd = present[repo]
        branch = git(rd, "rev-parse", "--abbrev-ref", "HEAD").strip()
        sha = git(rd, "rev-parse", "--short", "HEAD").strip()
        tree = [p for p in git(rd, "ls-tree", "-r", "--name-only", "HEAD").splitlines() if p]
        by_dir = defaultdict(list)
        for p in tree:
            by_dir[os.path.dirname(p)].append(p)
        lic = repo_license(rd)
        skill_files = [p for p in tree if os.path.basename(p) == "SKILL.md"]
        kept = 0
        for sf in sorted(skill_files):
            stats["skill_md_total"] += 1
            sdir = os.path.dirname(sf)
            try:
                text = open(os.path.join(rd, sf), encoding="utf-8", errors="replace").read(20000)
            except OSError:
                stats["unreadable"] += 1
                continue
            fm = frontmatter(text)
            name = clean(fm.get("name") or os.path.basename(sdir) or repo.split("/")[1], 80)
            desc = clean(fm.get("description", ""), 240)
            if not desc:
                stats["no_description"] += 1
                continue
            cat, score = classify(name, desc)
            if not cat or (repo in AGGREGATORS and score < 10):
                stats["not_relevant"] += 1
                continue
            if EXCLUDE.search(f"{name} {desc}") and not KEEP.search(f"{name} {desc}"):
                stats["excluded_dev"] += 1
                continue
            key = (re.sub(r"[^a-z0-9]", "", name.lower()), re.sub(r"[^a-z0-9]", "", desc.lower())[:60])
            if key in seen:
                stats["duplicate"] += 1
                continue
            seen[key] = True
            files = [p for p in tree if p == sf or p.startswith(sdir + "/")] if sdir else [sf]
            has_scripts = any("/scripts/" in "/" + p or p.endswith((".py", ".sh", ".ts", ".js", ".mjs")) for p in files)
            needs = [n for n, pat in NEEDS.items() if re.search(pat, f"{name} {desc} {text[:6000]}", re.I)]
            lname = name.lower()
            if name == "canvas-design":
                cat = "design"
            elif not needs and re.search(r"hook|script|caption|ideas?\b|copy|story|viral|content", lname):
                cat = "script"
            skills.append({
                "id": f"{repo}:{sdir or '.'}",
                "name": name,
                "description": desc,
                "repo": repo,
                "path": sdir,
                "ref": branch,
                "category": cat,
                "license": tidy_license(fm.get("license", ""), lic),
                "files": len(files),
                "runs_code": bool(has_scripts),
                "needs": needs,
                "featured": (repo, name) in FEATURED,
            })
            kept += 1
        sources.append({
            "repo": repo, "url": f"https://github.com/{repo}", "ref": branch, "commit": sha,
            "kind": "official" if repo in OFFICIAL else "aggregator" if repo in AGGREGATORS else "creator",
            "license": lic if lic != "none stated" else "No licence stated", "skills_in_repo": len(skill_files), "indexed": kept,
        })
    skills.sort(key=lambda s: (CAT_ORDER.index(s["category"]), order.index(s["repo"]), s["name"].lower()))
    out = {
        "version": 1,
        "generated": __import__("datetime").date.today().isoformat(),
        "note": "Index only. Skill contents stay in their source repositories under their own licences; "
                "the Studio downloads a skill from GitHub when you install it.",
        "sources": sources,
        "skills": skills,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(json.dumps({"repos": len(sources), "kept": len(skills), **stats}, indent=1))
    print(Counter(s["category"] for s in skills))
    print("featured found:", sum(1 for s in skills if s["featured"]), "of", len(FEATURED))
    have = {(s["repo"], s["name"]) for s in skills}
    print("featured missing:", sorted(FEATURED - have))
    for src in sources:
        print(f'{src["indexed"]:5d} / {src["skills_in_repo"]:5d}  {src["license"]:14s} {src["repo"]}')


main()
