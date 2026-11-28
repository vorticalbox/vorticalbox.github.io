# vorticalbox.github.io

My blog. Posts are markdown files in git, and the site is static HTML generated at build time. No CMS.

`AGENTS.md` is the list of writing tells to avoid. Use it when helping draft a post.

## Layout

```
AGENTS.md           writing tells to avoid when drafting a post
posts/              one .md file per post (frontmatter + markdown)
scripts/build.mjs   builds dist/ from posts/, src/pages/, src/assets/ and src/blog.css
src/templates.mjs   HTML templates (home, post, page, tags, RSS)
src/blog.css        shared styles, including the code highlighting colours
src/pages/          standalone pages, one .md file each (name.md -> /name/)
src/assets/         images and other files, copied to dist/assets/
.github/workflows/  deploy.yml (publish), ci.yml (build on PRs)
dist/               generated output (gitignored, built in CI)
```

## Adding a post

Create `posts/<anything>.md`:

```markdown
---
title: Post title
date: 2026-10-09
tags: [meta, experiments]
description: One-line summary shown on the home page and in RSS.
---

Markdown body...
```

Frontmatter fields:

| field         | required | notes                                    |
| ------------- | -------- | ---------------------------------------- |
| `title`       | yes      | also used to derive the URL slug         |
| `date`        | yes      | `YYYY-MM-DD`, treated as UTC             |
| `tags`        | no       | `[a, b]` array                           |
| `description` | no       | shown on home page + RSS                 |
| `slug`        | no       | override the slug derived from the title |

The URL will be `/posts/<slug>/`. The home page lists posts newest-first. `feed.xml` is an RSS feed of the latest 20.

### Tags

Each tag in `tags: [a, b]` gets a page at `/tags/<tag>/`, and `/tags/` lists them all with post counts. Tags on a post link to their page. Tags that slugify the same way (`Dev Ops`, `dev-ops`) share one page.

### Code blocks

Fenced code is highlighted at build time with [highlight.js](https://highlightjs.org/) (the `common` language set), so no JavaScript ships to the browser. Put the language after the opening fence, such as ` ```js `. A fence with no language, or one highlight.js does not know, is shown as plain text. The colours are the `.hljs-*` rules in `src/blog.css`.

### Images and other files

Put files in `src/assets/` and reference them from a post as `/assets/<file>`:

```markdown
![Alt text](/assets/diagram.png)
```

The build copies `src/assets/` to `dist/assets/` as is.

## Pages

Any `src/pages/<name>.md` becomes `/<name>/`. Frontmatter takes `title` (required), `description` and `slug`. `posts`, `tags` and `assets` are reserved. The header links to every page in `src/pages/` (sorted by file name, labelled with its `title`), followed by Tags and the RSS feed. The link for the page you are on gets `aria-current="page"`. The folder can be empty; it is kept in git with `.gitkeep`.

## Commands

```sh
npm run build   # one-shot build to dist/ (what CI runs)
npm run dev     # watch mode: rebuild on change + serve at http://localhost:4173
```

## Publishing

Push to `master`. The `deploy` workflow builds `dist/` and publishes it as a Pages artifact. That's the whole pipeline.

The repository's Pages source must be **GitHub Actions** (workflow builds), not "deploy from a branch":

```sh
gh api -X PUT repos/vorticalbox/vorticalbox.github.io/pages -f build_type=workflow
```

If it's set to a branch instead, Pages runs Jekyll on the repo root and the workflow still reports success. A green workflow is not proof the site published. Check the live URL.
