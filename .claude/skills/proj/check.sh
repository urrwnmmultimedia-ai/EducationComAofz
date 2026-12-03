#!/usr/bin/env bash
# Shows which account each CLI is using and whether it can see THIS project.
cd "$(dirname "$0")/../../.." || exit 1
REPO="urrwnmmultimedia-ai/EducationComAofz"
REF=$(grep -oE 'https://[a-z0-9]+\.supabase\.co' .env 2>/dev/null | head -1 | sed -E 's#https://([a-z0-9]+)\..*#\1#')

echo "== GitHub =="
gh auth status 2>&1 | grep -E "Logged in|Active account" | sed 's/^ *//'
perm=$(gh repo view "$REPO" --json viewerPermission -q .viewerPermission 2>/dev/null)
echo "repo $REPO: ${perm:-NO ACCESS}"

echo "== Supabase (ref ${REF:-?}) =="
list=$(supabase projects list -o json 2>/dev/null)
if [ -z "$list" ]; then echo "CLI: NOT LOGGED IN"
elif echo "$list" | grep -q "\"$REF\""; then echo "CLI: OK, project visible"
else echo "CLI: logged in, but project $REF NOT in this account"; fi

echo "== Vercel =="
who=$(vercel whoami 2>/dev/null | tail -1)
echo "CLI user: ${who:-NOT LOGGED IN}"
[ -n "$who" ] && vercel project ls 2>/dev/null | grep -iE "education|edu" || true
[ -f .vercel/project.json ] && echo "linked: $(cat .vercel/project.json)" || echo "linked: no (.vercel missing)"
