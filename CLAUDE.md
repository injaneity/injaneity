# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a portfolio website built with React, TypeScript, Vite, and Tailwind CSS v4. It is a Kindle/e-reader style reading experience for blog-style articles: markdown files in `src/content/` are rendered read-only with an e-ink paper shader overlay. There is no in-browser editing.

## Common Commands

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Lint the codebase
npm run lint

# Preview production build
npm preview
```

## Key Architecture Patterns

### Routing and Content System

All routes are handled by a single `ReaderPage` component:

- **Landing Page**: `/` → loads `src/content/00-landing.md`
- **Dynamic Routes**: `/:slug` → loads `src/content/{slug}.md`

Markdown files live in `src/content/` and are loaded dynamically using Vite's `?raw` import (see `src/lib/markdown.ts`). Files support optional YAML-ish frontmatter (`title`, `created`, `modified`) which drives the published/updated date display. `hidden: true` keeps an article out of home, the writing page, the feed, the sitemap and `llms.txt`; its page still works.

### Component Architecture

**ArticleView** (`src/components/reader/ArticleView.tsx`): The core read-only renderer:
- Renders markdown via `react-markdown` with `remark-gfm` (GFM tables, task lists, strikethrough), `rehype-raw` (inline HTML in markdown), and `rehype-highlight` (syntax-highlighted code blocks)
- Custom code blocks with language label and copy button
- Link handling: internal links navigate via React Router, external links open in a new tab, `[text](!url)` hrefs (`!` prefix) render as download links
- Images render as `<figure>` with captions from the title/alt text
- Page chrome: published/updated dates at the top, a collapsed search icon fixed bottom-left (expands on hover/click, results open upward), and a back-to-top / view-source button fixed bottom-right. Both corner controls live outside the `.eink-page` filtered subtree (a `filter` ancestor would re-anchor `position: fixed`).

**EInkShader** (`src/components/reader/EInkShader.tsx`): A fixed fullscreen WebGL canvas overlay (pointer-events: none, `mix-blend-mode: multiply`) running a fragment shader that adds paper grain, fibres, mottling, and a soft vignette for the e-ink look. It renders once per resize (static grain, no animation loop) and silently skips if WebGL is unavailable.

**EInkDitherFilter** (`src/components/reader/EInkDitherFilter.tsx`): An SVG filter (`#eink-dither`) applied via the `.eink-page` class to the search header + article subtree in `ArticleView`. It adds a tiled 4x4 Bayer threshold pattern and posterizes each color channel to 6 levels — real ordered dithering like an e-ink panel, but color-preserving so accent colors and link highlights keep their UX meaning. Note: the fixed corner button is intentionally outside this subtree because a `filter` ancestor re-anchors `position: fixed` descendants.

**ReaderPage** (`src/components/pages/ReaderPage.tsx`): Maps the route slug to a markdown file, manages loading/error states.

**SearchBar** (`src/components/layout/SearchBar.tsx`): Searches all pages discovered via `import.meta.glob` in `src/store/pagesStore.ts` (zustand).

### Styling System

Plain CSS. Article styles are in `src/index.css` under `.reader-content`. The site is black and paper white, with colour left to the doorway pictures; the palette is `src/theme.css`, and a test rejects hard-coded colours elsewhere. What is highlighted (selected text, the lit title, link washes) takes `--ray`, the colour of the light in the page's doorway (`rayOf` in `src/doorway/shadows.ts`). Two typefaces, both self-hosted: Figtree (`--sans`, `--reading`) for titles, headings and text, and Departure Mono (`--font`) as the accent, for dates, labels, navigation, rows of links and code. Departure Mono is a pixel font with one weight: use `--text`, `--small` or a multiple of 11px so it stays crisp, and mark emphasis with brightness. A paragraph of nothing but links with `·` between them becomes a row of links in it (`.link-row`), like the social links in the intro. Path alias `@/` maps to `src/`.

### Build Configuration

- Uses `rolldown-vite` (performance-optimized Vite fork)
- Manual chunks: `react-vendor`, `markdown-vendor` (react-markdown/remark/rehype/highlight.js), `ui-vendor`
- Path aliases configured in both `vite.config.ts` and `tsconfig.json`

## The Doorway

Home and every article open on a lit doorway (`.doorway` in `src/index.css`, markup in `scripts/generate-site.mjs`). On home it is live: `src/doorway/light.ts` is a small WebGPU renderer, exact direct light plus radiance sweeping between patches of surface for the bounces, and `src/doorway/doorway.ts` moves it (`src/doorway/stage.ts` is which shadow is up, and how one turns into the next). Each article's shadow is described by slug in `src/doorway/shadows.ts`, and each company's, a sculpture made from something in its own mark and not the logo itself (Codex's, for OpenAI, is the one exception), by name in `src/doorway/companies.ts`; going from one to another moves the pieces from the first arrangement to the second (`between`), so describe a frame around the light as `open` and what stands in it as `pieces` (`src/doorway/pieces.ts`). Only the koala (`src/doorway/koala.ts`) moves by itself: once the opening has played or been skipped it peeks around the shadow's edge into the intro's daylight and waves, never all the way out, a little differently and at a different moment each time, never into the sunset, and it waves from its place among the companies. Everything else moves only on its way from one scene to the next. Only what has changed is drawn, so stillness is what keeps the page cheap.

Home holds everything: the intro (`00-landing.md`), the writing (the articles, then the links after `<!-- posts -->` in `writing.md`) and the experience (each `### Role, [Company](link)` in `01-experience.md`). `/writing/` and `/01-experience/` are still built, as the pages where those are edited, but only the signed-in owner gets links to them. The company being read about throws its shadow as the page scrolls; pointing at another does too.

 `npm run doorway <slug>` takes the still its page shows, `public/doorway/<slug>.webp` (needs a GPU, ffmpeg and Playwright's Chromium). The door, the intro, the writing and the experience are scroll-snap stops, switched on (`data-stops`) once home has scrolled itself to the intro. On phones the door stays at the top and the page passes behind it; there is no hovering there, so each title throws its shadow as it scrolls up to the door, and is a stop too. Measure stops on phones from the top, never the bottom: the browser's bars change the height of the screen, and a stop that moves takes the page with it. Without WebGPU home shows the daylight still. Links to a page show its `image`, else `<slug>.card.jpg` from the same command, else home's card. `npm run record <name> [<name>…] [1080x1920]` films animations (`src/doorway/animations.ts`, where to add one) and shadows with the door as their frame, from the first screen and back to it, into `recordings/`, which is not committed. Keep shadows grounded: real things in believable light, never icons. Articles without one fall back to daylight. Only home runs `src/doorway/doorway.ts`.

## Content Management

To add new articles:
1. Create a markdown file in `src/content/` (e.g., `src/content/rant-04.md`), optionally with frontmatter:
   ```markdown
   ---
   created: 2026-01-30
   modified: 2026-02-20
   ---
   # Title
   ```
2. The route `/rant-04` works automatically via the wildcard route in `App.tsx`, and the page appears in search automatically.

Special markdown conventions:
- `###### text` (h6) renders as a small sans-serif gray "metadata subheading"; `**bold**` inside it renders in accent orange. The auto-generated byline under the title (`⎇ zanechee.dev · Published/Updated date`) uses the same format.
- `[text](!url)` (`!` prefix) renders as a download link.
