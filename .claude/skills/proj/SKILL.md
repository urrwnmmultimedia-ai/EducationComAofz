---
name: proj
description: See and manage this project's GitHub repo, Supabase project and Vercel deployment, and switch the logged-in account. Use when the user says "proj", asks to check/see/look at GitHub, Supabase, Vercel, deploys, DB, logs of this project, or says they logged in / switched account in Edge ("login ผ่าน edge แล้ว", "สลับบัญชี", "login แล้ว").
---

# proj: GitHub, Supabase and Vercel for Education-Com

| Service | This project | Tool used |
|---|---|---|
| GitHub | `urrwnmmultimedia-ai/EducationComAofz` (git remote `origin`) | `gh` CLI |
| Supabase | ref from `.env` → `VITE_SUPABASE_URL` (currently `nsixwfekdsogblxxrkwm`) | `supabase` CLI (claude.ai Supabase MCP only if it lists this ref) |
| Vercel | project `urrwnm-com` in team COM19 (https://urrwnm-com.vercel.app), Git-connected to the repo above | `vercel` CLI (installed globally with npm) |

Accounts that worked on 2026-12-03: GitHub `urrwnmmultimedia-ai` (ADMIN on repo; `nanthapongaofz` is also kept, READ only), Vercel `urrwnmmultimedia-ai`, Supabase CLI login that sees the ref. The folder is already linked (`.vercel/`, `supabase/.temp/`, both gitignored). If `vercel link` adds lines to `.gitignore`, revert them (`git checkout -- .gitignore`): `*.local` and `.vercel` already cover it.

Default browser on this machine is Microsoft Edge, and all login flows open there.

## 1. Check access first, every time

```bash
bash .claude/skills/proj/check.sh
```

Report to the user in Thai in one short table: account in use, and whether it can see this project (GitHub: permission READ/WRITE/ADMIN).

## 2. Switching or logging in: "login ผ่าน edge แล้ว"

The user means: in Edge they are already signed in to the account they want on github.com, supabase.com and/or vercel.com. Your job is to do the rest. Don't ask them to run commands.

1. Work out which services to switch: the ones they named, else the ones check.sh shows as wrong or missing, else `all`.
2. Run, **in the background** (`run_in_background: true`), one run per service or `all`:
   ```bash
   bash .claude/skills/proj/login.sh all
   ```
3. Read its output after a few seconds and tell the user exactly what to click, in Thai, briefly:
   - **GitHub**: Edge opens `github.com/login/device`. The code (`GITHUB_CODE=`) is already in the clipboard. Tell them to press Ctrl+V → Continue → Authorize. Show the code too.
   - **Vercel**: Edge opens the device page with the code filled in. Tell them to click Allow/Confirm.
   - **Supabase**: a black console window titled SUPABASE LOGIN opens. Tell them to click it and press Enter if asked; Edge then opens the Supabase CLI login page → Authorize → copy the 8-character code from Edge, paste it into the black window, press Enter. (The window must keep `--agent no --output-format text`: without them Supabase CLI v3 sees it runs under Claude and fails with `NonInteractiveError`.)
   - Do them **one at a time** (`login.sh github`, then `vercel`, then `supabase`) and wait for each to finish; the user prefers that.
4. When the background run finishes (you are notified), run `check.sh` again and report.

GitHub keeps several accounts: to go back to one already logged in, use `gh auth switch -h github.com -u <user>` instead of a new login. Vercel and Supabase CLIs hold one account at a time, and a new login replaces it.

If the claude.ai Supabase or Vercel **MCP connector** is needed and shows the wrong account, the only way to change it is for the user to type `/mcp` and pick the connector. Say that in one line. Prefer the CLIs, which this skill can switch.

## 3. Looking at things (read-only by default)

GitHub
- `gh repo view urrwnmmultimedia-ai/EducationComAofz`, `gh pr list`, `gh issue list`, `gh run list` (Actions), `gh api ...`

Supabase (set `REF` from `.env`)
- `supabase projects list`
- `supabase link --project-ref $REF` once (writes `supabase/.temp`, which is gitignored), then `supabase migration list --linked`, `supabase functions list --project-ref $REF`, `supabase db dump --linked --schema public -f <scratchpad file>`, `supabase inspect db ...`
- SQL/data: use the Supabase MCP `execute_sql` only if `list_projects` shows this ref. Otherwise use `supabase db query --linked "<sql>"` if that version has it, or ask the user.

Vercel
- `vercel whoami`, `vercel project ls`
- Link once: `vercel link --yes --project <name>` (writes `.vercel/`, which is gitignored). Then `vercel ls` (deployments), `vercel inspect <url>`, `vercel logs <url>`, `vercel env ls`.

## Rules

- Anything that changes things (push, deploy, `vercel env add/rm`, migrations, `db push`, SQL writes) needs the user's OK first, as usual.
- Never print or save tokens. Never put `.env` values other than the project ref in output.
- If `check.sh` shows a mismatch, say which login is needed and offer to start it (step 2).
