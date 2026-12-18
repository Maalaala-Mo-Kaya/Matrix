# Flowchart workflow (for the team)

The flowcharts show how the system works, so they must change whenever the system changes.
`.plans/Sched_Matrix_Process_Flowcharts.drawio` is the **master**; the copy under `.docs/Flowchart/` must stay identical.

You do **not** have to remember anything: GitHub sends a notice when pages are out of date. This page is how to fix them.

## One-time setup (each person, each computer)

You need Python 3, Node.js, a Chromium-based browser (**Google Chrome, Brave or Microsoft Edge**; any one of them) and internet.

```
git clone --branch v1.6 https://github.com/AvanirOmitsumete/ACLC-Draw.io-Flowchart-Skill.git ~/.claude/skills/drawio-flowchart
cd ~/.claude/skills/drawio-flowchart
npm install
```

PowerShell: use `$HOME\.claude\skills\drawio-flowchart` instead of `~/.claude/skills/drawio-flowchart`.

Edit flowcharts with the **draw.io desktop app** (recommended) and turn off **File > Properties > Compressed**. The tools cannot read compressed files and the check will tell you.

Below, `<tool>` means `~/.claude/skills/drawio-flowchart`. Run commands from the repo root.

## When you change the code

1. Pull the latest branch first (`git pull`).
2. Make your code change and commit it.
3. See what is out of date:
   ```
   python <tool>/scripts/drift.py
   ```
   It lists each flowchart page whose code changed, the changed files, and who changed them. If it says `OK`, you are done.
4. Update those pages (two ways below).
5. Check, refresh the copy, mark, commit:
   ```
   python <tool>/scripts/check.py            # must say: ok (no new findings)
   python <tool>/scripts/sync.py             # copies master to .docs
   python <tool>/scripts/drift.py --mark page6 page8     # only pages you really reviewed
   ```
   Commit the code, the master, the `.docs` copy and `flowchart.synced.json` together.

### Way A: ask your AI (Claude Code in VS Code)

The skill `flowchart-editing` is in this repo, so Claude Code already knows the rules. Say:

> Use the flowchart-editing skill. Run the drift report and update every flowchart page it lists to match the code changes. Follow the drawing rules, run the check, and show me screenshots. Do not mark a page until I approve it.

Then **look at the screenshots yourself**. The AI cannot tell if the steps are true. Approve, and ask it to mark the pages, sync, and commit.

Other AI tools (Copilot, Cursor, Codex) do not read `.claude/skills/`. Give them the file `AGENTS.md` from the tool folder, or just use Way B.

### Way B: by hand

Open the master in draw.io, change the pages, follow the rules in `.claude/skills/flowchart-editing/SKILL.md`, save in the same place, then run step 5. Helpers: `shift.py` (make room), `dbfix.py` (straighten database arrows).

## If you get a flowchart notice

GitHub tells the team when the flowchart is out of date or broken. **It never blocks anything**; it is only a heads-up:

- **On a pull request:** a comment from github-actions appears on the pull request, listing the pages that are out of date. It updates when you push again and says "all good" when fixed.
- **After a push to `main`** (with or without a pull request): an issue called "Flowchart needs updating after a push" (label `flowchart-drift`) is opened and the person who pushed is mentioned, plus a yellow warning on the Actions run page. Later pushes update the same issue, and it closes itself when the flowchart is back in sync.
- **On your own computer (optional, one command):** `python <tool>/scripts/install_hook.py` prints a boxed notice right after `git commit` if the flowchart is out of date or broken. It never blocks a commit. Remove it with `--uninstall`.

To fix it, follow "When you change the code" above. Common messages:

| Message | What to do |
|---|---|
| Pages out of date | Run `drift.py`, update the listed pages, `drift.py --mark <page>`, commit `flowchart.synced.json` |
| "lost cell id(s)" | You deleted shapes. Undo, or ignore if it was on purpose (on a pull request a maintainer can add the label `flowchart-allow-removal` to silence it) |
| "COMPRESSED" | draw.io: File > Properties > untick Compressed, save again |
| ".docs copy differs" | `python <tool>/scripts/sync.py` and commit |
| New finding from `check.py` | See the list in `<tool>/FINDINGS.md`. Never run `--update-baseline` just to make it pass |

Maintainers: set the repository variable `FLOWCHART_NOTIFY` (Settings > Secrets and variables > Actions > Variables) to a list like `@alice @bob` to mention more people in every notice.

## Using Brave

- **Running the check:** it works in Brave. The tool looks for Chrome, Brave and Edge in their normal places and uses the first one it finds. To force Brave, put its path in `flowchart.config.json`:
  ```
  "browserPath": "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe"
  ```
  or set the environment variable `FC_BROWSER` to the same path (macOS: `/Applications/Brave Browser.app/Contents/MacOS/Brave Browser`; Linux: `/usr/bin/brave-browser`). The check opens its own temporary browser window, so your Brave tabs and settings are not touched.
- **Editing in Brave:** you can use https://app.diagrams.net in Brave. Brave may not let a web page save straight back to your file; if so, use File > Save as / Export, replace the file in the repo with the downloaded one, and make sure **Compressed is off** (File > Properties). The desktop app avoids this.
- **Viewing screenshots:** `check.py --shots 6` prints a folder; open the `.png` files in Brave.

## Limits

- The map `flowchart.map.json` is a rough guess of which files belong to which page. If a page is flagged too often or never, fix the map.
- `drift.py` tells you where to look; a person decides whether the flowchart really needs to change. A pure styling change can be marked after a quick look.
- The check runs in the draw.io *viewer*. Open the changed page once in the desktop app too.
