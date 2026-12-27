# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
bun install
bun run dev      # localhost:4321
bun run build    # static output to dist/ — fetches GitHub release feeds, needs network
bun run preview
```

No tests, no linter, no formatter. `tsconfig.json` extends `astro/tsconfigs/strict`; type errors
surface via `astro check`/editor, not a script.

## Architecture

Astro 6 static site (`output: static`, no UI framework). Client JS exists in two
places only: the WebGPU hero island (see **Home hero** below) and the preview on `/apps/kleoth/` (see
**App page** below); everything else ships zero JS. Two content sources:
hand-written markdown posts, and GitHub release feeds pulled at build time.

**Home hero** is `src/components/HeroSignal.astro`: a full-bleed dark plate under the masthead
running a WebGPU perspective grid (grey-white streaks, faint stars) as one raw WGSL
fullscreen-triangle fragment shader — no libraries. The grid behaves like a lattice of strings, and
every interaction is expressed in its own line geometry (no cursor change, no spots, no rings —
those were tried and rejected): the camera sways *and* dollies with the pointer (`SWAY`/`DOLLY`
consts), the lines nearest the cursor's projected floor point part around it via a domain warp of
the plane, and a click strums the nearby columns and rows — they ring with per-string pitch in an
outward sweep and flash briefly as it reaches them (a 4-slot event ring buffer in the uniforms).
A click in the *sky* (above the horizon) instead calls down a lightning bolt: vertical, standing on
the horizon far out like real lightning — the click only picks *where* along the horizon (the bolt's
foot projects exactly onto the click's screen x; `skyStrike()` aims with the camera's *target* pose
and clamps depth along the ray so the alignment holds) — and a crisp citron pulse then rides the
struck column in toward the viewer, fast from far and easing near (closed-form `zapHead()`). The
colour thesis: everything is dark and white, and interaction turns it citron — so the strum flash is
citron too. The pulse is *only the line*: a neon body, floor glow, and foot glint were all tried and
rejected as cheap-looking; don't add lights around it. Lightnings live in a JS list (`zaps`), not a
ring buffer: dead ones leave, up to `ZAP_MAX` (64) can be alive at once, and the shader loops only
to `u.zapN` — so the table is big for free and nothing gets stolen at human click rates. Bolt
geometry is a screen-space 5-segment polyline rebuilt on the CPU every frame (`zn`, horizontal
jitter only, re-seeded every 60 ms) so it stays pinned while the camera sways. Rapid clicks on the
plate would select the headline — a `mousedown` guard on `e.detail > 1` prevents that.
The camera formula exists in WGSL and in a JS family that must mirror it exactly, `SWAY`/`DOLLY`
included: `camPose()`, `rayDir()`, `floorHit()` (pointer → floor point, feeds `u.hit`),
`skyStrike()` (sky click → strike column and depth), and `project()` (floor point → screen, the
exact inverse of `rayDir`).

Shader compile time is the hero's real performance constraint, not frame time: the same WGSL
compiles in 26 ms in Chrome-on-Metal and took 500+ ms in Safari (and reportedly up to a minute on
some Windows drivers) when the per-string ringing math lived inside unrolled shader loops. Hence two
rules. First, the per-string physics (`ring()`, falloff, flash) runs on the CPU in `fillTables()`
and reaches the shader as small uniform tables (`ca`/`ra`/`cf`/`rf`, 8 slots per strum, slot 7
always zero; `fillZaps()` does the same for lightning: `zc`/`zb`/`zn`); the shader loops contain
only lookups and polynomial `bump()`s — keep transcendentals out of them, and prefer loop bounds
read from a uniform (`u.zapN`) over constants, since a dynamic bound cannot be unrolled and the
full pipeline then compiles as fast as the stub. Second, startup builds two pipelines from one source: `wgsl(false)` (no strings code,
paints in tens of ms, fades the canvas in) and `wgsl(true)`, compiled only after that first frame
has been presented — Safari's GPU process otherwise holds the frame back until the full compile
finishes — and swapped in when ready. Reduced-motion uses the light pipeline only. The hero text
(h1/stamp/intro) is slotted
in from `index.astro`, so slotted-content styling in the component must use `:global()`. Degradation
is deliberate and silent: no `navigator.gpu` → the CSS dark plate with white hero text stands alone;
`prefers-reduced-motion` → the shader renders exactly one static frame; otherwise an
IntersectionObserver pauses the rAF loop while the plate is off-screen. The full-bleed breakout
(`margin-inline: calc(50% - 50vw)`) overshoots by the scrollbar gutter — `overflow-x: clip` on
`body` in `Base.astro` exists to absorb that; don't remove it.

**`src/site.config.ts` is the registry.** `TOOLS` drives the machinery: `content.config.ts` derives
a `releases_<name>` collection per tool via `@ascorbic/feed-loader` against
`https://github.com/<repo>/releases.atom`, and both the home grid and the changelog sections render
straight from it. Posts never feed that grid — a post about a tool shows up in `/posts/` only.

Adding a tool is *not* one edit, despite what the README says. The `TOOLS` entry, then three bits of
hand-written prose that name the tools individually: the hero sentence in `index.astro`,
`SITE.description`, and the `description` on changelog's `<Base>`. Declaration order in `TOOLS` is
the render order on both pages — nothing sorts by date. `accent` on each entry is vestigial:
declared, read by nothing. `page` (optional) is the tool's own page on this site: the home page then links
the name there instead of to GitHub. Only kleoth has one.

A tool with no GitHub releases is fine and needs no special-casing: the home ledger lists it with an
outlined `wip` stamp in place of a version, and `changelog.astro` filters it out entirely so the page
never shows a bare heading with nothing under it. Astro logs `The collection "releases_<name>" does
not exist or is empty` during the build for such a tool — that warning is the expected path, not a
failure.

Both
`index.astro` and `changelog.astro` read those collections and normalize each entry the same way
(`data.updated ?? data.published` for the date — GitHub's atom leaves `published` null; `data.content`
for the body), each wrapped in try/catch so a failed feed degrades to an empty section rather than
breaking the build. If you change that normalization, change it in both places.

**App page** `/apps/kleoth/` is `src/pages/apps/kleoth.astro` around `KleothPreview.astro`, a clickable
preview of the Mac app. The preview is the custom element `<kleoth-preview>` in `src/apps/kleoth/`:
`data.ts` (meetings, dictations: all invented, keep it so), `preview.ts`, `preview.css` (goes into the shadow
root, so no style leaks either way), `icons.ts` (Lucide, licence in `public/apps/kleoth/icons-license.txt`;
never Apple's SF Symbols, their licence forbids it on a website) and `covers/`. It is imported when it comes
near the screen. Keys are heard and the inside scrolls only while the focus is in it; below 720px it shows one
part of the app at a time and nothing scrolls inside. It follows the visitor's light or dark setting, the page
around it stays light. The words on the page are those of the Kleoth README; when the app changes, change both.

**Posts** live in `src/content/posts/*.md`; the frontmatter contract is the `posts` schema in
`src/content.config.ts` (`title`, `description`, `date`, `tags[]`, optional `tool` tying it to a
TOOLS entry, `draft`). Slug = filename. `draft: true` is filtered out of the home page, `/posts/`,
`/rss.xml`, and `getStaticPaths` in `[...slug].astro` — but *not* out of `src/pages/og/[...route].ts`,
which generates an OG image for every post including drafts.

**OG images** are generated at build by `astro-og-canvas` at `/og/<post-id>.png`, referenced from
`[...slug].astro`; `/apps/kleoth/` has its own entry in that file; other pages fall back to `/og/site.png`.

**All styling is one global block** at the bottom of `src/layouts/Base.astro` — there is no CSS
file and no Tailwind. Pages add only page-local `<style>` for their own bits (`HeroSignal.astro`
carries its own scoped block for the dark plate and its white-on-dark hero text overrides). The shared vocabulary
lives there and pages depend on those class names: `.ledger`/`.lrow` (full-width ruled rows, used
for tools — `124px 1fr auto`: pixel-font rail of index + date, then name/blurb/repo, then the version
stamp; `.ver.wip` is the outlined no-release variant), `.rows`/`.row` (date + title list, used for
posts and releases), `.prose` (post body, including `table`), `.stamp` (citron "latest:" badge),
`.meta`/`.note`/`.intro`, `.rise` (staggered entrance, honors `prefers-reduced-motion`). Both ruled
primitives close their rectangle at any item count — there is deliberately no filler-cell hack.
The `.lrow` rail collapses to a horizontal line above the name below 620px.
Design language: paper `#fbfbf9`, ink `#18181b`, one accent — citron
`--signal: #c8ff00` used only for hover underlines and markers; Geist / Geist Mono / Silkscreen
(the pixel font is for meta lines and dates only); hard 1px rules instead of cards or shadows.
Cross-document crossfade comes from native `@view-transition`, not JS.

Dates render as `YYYY-MM-DD` via a local `iso()` helper duplicated in each page that needs it.

Note: `docs/superpowers/specs/2026-06-05-house-style-refactor-design.md` records an earlier design
direction (JetBrains Mono, indigo brand, 1060px shell). The current `Base.astro` supersedes it —
treat the code as the contract, not that spec.

## Release → post pipeline

Each tool repo fires a `repository_dispatch` (`tool-release`) at this repo on release. That event
triggers both workflows:

- `deploy.yml` — rebuilds and deploys, so `/changelog` picks up the release immediately.
- `release-post.yml` — opens a PR with a scaffolded `draft: true` announcement post. Edit it, set
  `draft: false`, merge to publish. The PR is optional; the changelog does not depend on it.

`deploy.yml` (also on push to `main`) builds with bun, rsyncs `dist/` to a timestamped
`releases/<UTC>` dir on the server, then flips `current` via atomic symlink and prunes to the last
5. Rollback = re-point the symlink by hand.

`PUBLIC_UMAMI_WEBSITE_ID` (CI variable `UMAMI_WEBSITE_ID`) gates the Umami script tag in
`Base.astro` — analytics are simply absent in local dev.
