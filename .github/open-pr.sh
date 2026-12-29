#!/usr/bin/env bash
# Opens or updates one pull request with whatever changed in data/ and public/.
# Usage: open-pr.sh <branch> <title> <file with the description>
set -euo pipefail
branch=$1 title=$2 body=$3
if [ -z "$(git status --porcelain data public)" ]; then echo "No changes."; exit 0; fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git switch -C "$branch"
git add data public
git commit -m "$title"
git push --force origin "$branch"
if [ "$(gh pr list --head "$branch" --state open --json number --jq length)" = "0" ]; then
  gh pr create --base "$BASE" --head "$branch" --title "$title" --body-file "$body"
else
  gh pr edit "$branch" --body-file "$body"
fi
