#!/usr/bin/env bash
# Starts the browser login for GitHub / Vercel / Supabase in Microsoft Edge.
# Usage: bash .claude/skills/proj/login.sh <github|vercel|supabase|all>
# Run it in the background (it waits until the user clicks Authorize in Edge).
set -u
target="${1:-all}"
logdir="${TMPDIR:-/tmp}/proj-login"; mkdir -p "$logdir"

edge() { cmd //c start "" msedge "$1" >/dev/null 2>&1 || cmd //c start "" "$1"; }

wait_for() { # file regex -> prints the first match (waits up to 30s)
  for _ in $(seq 1 60); do
    m=$(grep -oE "$2" "$1" 2>/dev/null | head -1); [ -n "$m" ] && { echo "$m"; return 0; }
    sleep 0.5
  done; return 1
}

login_github() {
  : > "$logdir/gh.txt"
  gh auth login --web -h github.com -p https </dev/null > "$logdir/gh.txt" 2>&1 &
  pid=$!
  code=$(wait_for "$logdir/gh.txt" '[A-Z0-9]{4}-[A-Z0-9]{4}') || { echo "GITHUB: ERROR"; cat "$logdir/gh.txt"; return; }
  edge "https://github.com/login/device"
  echo "GITHUB_CODE=$code   (already in clipboard; paste with Ctrl+V in Edge)"
  wait $pid; echo "GITHUB: login exit $?"
  gh auth status 2>&1 | grep -E "Logged in|Active account"
}

login_vercel() {
  : > "$logdir/vc.txt"
  vercel login </dev/null > "$logdir/vc.txt" 2>&1 &
  pid=$!
  url=$(wait_for "$logdir/vc.txt" 'https://vercel\.com/oauth/device\?user_code=[A-Z0-9-]+') || { echo "VERCEL: ERROR"; cat "$logdir/vc.txt"; return; }
  edge "$url"
  echo "VERCEL_URL=$url"
  wait $pid; echo "VERCEL: login exit $?"
  vercel whoami 2>&1 | tail -1
}

login_supabase() {
  # supabase login needs a real terminal: open one. It opens Edge (default browser) itself;
  # the user clicks Authorize and types the code shown in Edge into that window.
  powershell.exe -NoProfile -Command "Start-Process cmd -ArgumentList '/k','title SUPABASE LOGIN - type the code from Edge here & supabase login --agent no --output-format text --name education-com'"
  echo "SUPABASE: console window opened; waiting for login..."
  for _ in $(seq 1 300); do
    supabase projects list -o json >/dev/null 2>&1 && { echo "SUPABASE: logged in"; return; }
    sleep 2
  done
  echo "SUPABASE: timed out (10 min)"
}

case "$target" in
  github) login_github ;;
  vercel) login_vercel ;;
  supabase) login_supabase ;;
  all) login_github & login_vercel & login_supabase & wait ;;
  *) echo "usage: login.sh <github|vercel|supabase|all>"; exit 2 ;;
esac
