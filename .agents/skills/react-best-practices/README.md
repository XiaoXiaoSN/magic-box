# react-best-practices: maintenance

`SKILL.md` is what an agent reads. This file is for whoever updates the skill.

## Layout

| Path       | Origin                                                       | Formatter                                           |
| ---------- | ------------------------------------------------------------ | --------------------------------------------------- |
| `rules/`   | Upstream, byte-identical                                     | Unmodified (never reformat or edit files in `rules/`) |
| `project/` | Written for `magic-box`                                      | Hand-maintained in repo Markdown/TS conventions     |
| `SKILL.md` | Written for `magic-box`; omits RSC/SSR/SWR-only upstream ids | Hand-maintained                                     |

Nothing under `rules/` is edited. A rule that needs a `magic-box`-specific answer gets a file with the same id in `project/`, and `SKILL.md` points at that one (`(project/)`).

For local Claude Code setups that read `.claude/skills`, symlink `.claude/skills -> ../.agents/skills` (kept untracked via `.claude/.gitignore`).

## Sources

- `rules/`: [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills), `skills/react-best-practices/rules`, MIT. Synced at commit `1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62`.
- `project/platform-*`: adapted from [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance), `skills/modern-web-guidance/guides`, Apache-2.0. Read at commit `64a6d708f5a43f2cd3fde5d4d7db3905ba1bdf65`. The guides are vanilla HTML/CSS/JS, so they are rewritten for React 19, plain CSS custom properties, and MUI rather than copied, and each file names the guide it came from.

## Omitted Upstream Rules

`rules/` retains all upstream files untouched so `diff -r` stays empty on re-sync, while `SKILL.md` intentionally omits rules that require Next.js App Router, React Server Components, SSR hydration, or SWR:

- `server-*` (RSC, Server Actions, Next.js `after()`)
- `async-api-routes` (Next.js route handlers)
- `rendering-hydration-no-flicker`, `rendering-hydration-suppress-warning` (SSR hydration)
- `client-swr-dedup` (SWR)

## Re-syncing `rules/`

1. Clone upstream and note the new commit.
2. Replace `rules/` with upstream's `rules/` wholesale. `diff -r` between the two must print nothing.
3. Compare upstream's `SKILL.md` quick reference with ours: add new client-applicable ids, list any new RSC/SSR-only ids under **Omitted Upstream Rules**, and keep the `project/` substitutions.
4. For each id in `project/` that shadows an upstream rule (`bundle-dynamic-imports`, `bundle-defer-third-party`, `client-event-listeners`, `client-localstorage-schema`), read the upstream diff and decide whether the override still holds.
5. Update the commit hash above.
6. Run the index check below, then `bun run lint`.

Index check, run from `.agents/skills/react-best-practices` in `zsh`/`bash`. It prints nothing when every indexed id resolves to a file and every non-omitted rule file is indexed:

```bash
ids=$(grep -o '^- `[a-z0-9-]*`' SKILL.md | sed 's/^- `//; s/`$//' | sort -u)
files=$( (ls rules project) | grep '\.md$' | grep -v '^_' | sed 's/\.md$//' | sort -u)
comm -3 <(echo "$ids") <(echo "$files" | grep -Ev '^(server-|async-api-routes$|rendering-hydration-|client-swr-dedup$)')
```

## Adding a `platform-` Rule

Take a Modern Web Guidance guide only when all of these hold:

- The pattern exists in `magic-box`'s browser client code (`src/`).
- It aligns with the repository's shared components (`@components/Controls`, `ModalShell`, `@mui/material/Dialog`, `CustomizedSnackbar`) and plain CSS custom properties (no Tailwind classes).
- It works without fallback code in every current browser, or degrades to a no-op.
- Neither an upstream rule nor Biome (`bun run lint`) already covers it.

Check every JSX attribute and event type against `@types/react` when translating from HTML, and leave browser version numbers out of the rule text.
