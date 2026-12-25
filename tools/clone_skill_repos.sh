#!/usr/bin/env bash
# usage: tools/clone_skill_repos.sh <repos-dir> tools/skill-repos.txt
# Sparse, blob-less clones: only SKILL.md and licence files are downloaded. Nothing is executed.
set -u
DEST="$1"; LIST="$2"
export GIT_LFS_SKIP_SMUDGE=1 GIT_TERMINAL_PROMPT=0
while read -r repo; do
  [ -z "$repo" ] && continue
  dir="$DEST/${repo//\//__}"
  [ -d "$dir/.git" ] && { echo "have $repo"; continue; }
  mkdir -p "$dir"
  if git clone -q --depth 1 --filter=blob:none --no-checkout "https://github.com/$repo.git" "$dir" 2>/dev/null; then
    git -C "$dir" sparse-checkout init --no-cone >/dev/null 2>&1
    git -C "$dir" sparse-checkout set --no-cone '/**/SKILL.md' '/SKILL.md' '/LICENSE*' '/LICENCE*' '/COPYING*' '/license*' >/dev/null 2>&1
    if timeout 240 git -C "$dir" checkout -q 2>/dev/null; then
      n=$(find "$dir" -name SKILL.md -not -path '*/.git/*' | wc -l)
      echo "ok   $repo  skills=$n  sha=$(git -C "$dir" rev-parse --short HEAD)  branch=$(git -C "$dir" rev-parse --abbrev-ref HEAD)"
    else echo "FAIL checkout $repo"; fi
  else
    rmdir "$dir" 2>/dev/null; echo "MISS $repo"
  fi
done < "$LIST"
