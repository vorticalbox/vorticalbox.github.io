#!/usr/bin/env node
/**
 * vorticalbox.github.io: static blog builder.
 *
 * Reads posts/*.md and src/pages/*.md (frontmatter + Markdown) and writes a
 * fully static site to dist/:
 *
 *   dist/index.html                home page with the post list
 *   dist/posts/<slug>/index.html   one clean URL per post
 *   dist/<page>/index.html         one per src/pages/<page>.md (e.g. /about/)
 *   dist/tags/index.html           tag index
 *   dist/tags/<tag>/index.html     posts for one tag
 *   dist/assets/...                copied from src/assets/
 *   dist/feed.xml                  RSS feed
 *   dist/blog.css                  shared styles (copied from src/)
 *
 * HTML lives in src/templates.mjs. Fenced code is highlighted at build time
 * with highlight.js; the token colours are in src/blog.css.
 *
 * Usage:
 *   node scripts/build.mjs           build once (used by CI)
 *   node scripts/build.mjs --watch   rebuild on change + serve at :4173
 */
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  watch,
  statSync,
  rmSync,
  cpSync,
  existsSync,
} from 'node:fs';
import { join, resolve, sep, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'node:http';
import { marked } from 'marked';
import hljs from 'highlight.js/lib/common';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = join(root, 'posts');
const srcDir = join(root, 'src');
const pagesDir = join(srcDir, 'pages');
const assetsDir = join(srcDir, 'assets');
const distDir = join(root, 'dist');

// URL prefixes the build writes itself; a page may not reuse them.
const RESERVED_SLUGS = new Set(['posts', 'tags', 'assets']);

marked.setOptions({ gfm: true, breaks: false });
marked.use({
  renderer: {
    code({ text, lang }) {
      const name = (lang || '').trim().split(/\s+/)[0];
      const language = name && hljs.getLanguage(name) ? name : null;
      const html = language
        ? hljs.highlight(text, { language, ignoreIllegals: true }).value
        : text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<pre><code class="hljs${language ? ` language-${language}` : ''}">${html}\n</code></pre>\n`;
    },
  },
});

/** Re-imported on every build so template edits show up in watch mode. */
const loadTemplates = () =>
  import(`${pathToFileURL(join(srcDir, 'templates.mjs')).href}?t=${Date.now()}`);

// ---------- helpers ----------

/** Minimal frontmatter parser: `key: value` lines, `[a, b]` arrays. */
function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value.startsWith('[') && value.endsWith(']')) {
      meta[kv[1]] = value
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      meta[kv[1]] = value.replace(/^["']|["']$/g, '');
    }
  }
  return { meta, body: raw.slice(m[0].length) };
}

const mdFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : []);

function loadPosts({ slugify }) {
  const seen = new Map();
  const posts = [];
  for (const file of mdFiles(postsDir)) {
    const raw = readFileSync(join(postsDir, file), 'utf8');
    const { meta, body } = parseFrontmatter(raw);
    if (!meta.title || !meta.date) {
      console.warn(`[blog] ${file}: missing title or date in frontmatter, skipping`);
      continue;
    }
    let slug = meta.slug ? slugify(meta.slug) : slugify(meta.title);
    const n = seen.get(slug) ?? 0;
    if (n > 0) slug += `-${n + 1}`;
    seen.set(slug, n + 1);
    posts.push({
      file,
      slug,
      title: meta.title,
      date: new Date(`${meta.date}T00:00:00Z`),
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      description: meta.description || '',
      wordCount: body.trim().split(/\s+/).length,
      bodyHtml: marked.parse(body),
    });
  }
  posts.sort((a, b) => b.date - a.date);
  return posts;
}

/** Standalone pages: src/pages/<name>.md -> /<name>/ (or frontmatter `slug`). */
function loadPages({ slugify }) {
  const pages = [];
  for (const file of mdFiles(pagesDir)) {
    const { meta, body } = parseFrontmatter(readFileSync(join(pagesDir, file), 'utf8'));
    const slug = slugify(meta.slug || basename(file, '.md'));
    if (!meta.title) {
      console.warn(`[blog] pages/${file}: missing title in frontmatter, skipping`);
      continue;
    }
    if (RESERVED_SLUGS.has(slug)) {
      throw new Error(`pages/${file}: slug "${slug}" is reserved`);
    }
    pages.push({ slug, title: meta.title, description: meta.description || '', bodyHtml: marked.parse(body) });
  }
  return pages;
}

/** Group posts by tag. Tags that slugify the same share one page. */
function collectTags(posts, { slugify }) {
  const bySlug = new Map();
  for (const p of posts) {
    for (const name of p.tags) {
      const slug = slugify(name);
      if (!bySlug.has(slug)) bySlug.set(slug, { name, slug, posts: [] });
      const tag = bySlug.get(slug);
      if (!tag.posts.includes(p)) tag.posts.push(p);
    }
  }
  return [...bySlug.values()].sort((a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name));
}

const writePage = (...segments) => {
  const html = segments.pop();
  const dir = join(distDir, ...segments);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
};

// ---------- build ----------

async function build() {
  const t = await loadTemplates();
  const posts = loadPosts(t);
  const pages = loadPages(t);
  const tags = collectTags(posts, t);

  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  writeFileSync(join(distDir, 'index.html'), t.homePage(posts, pages));
  for (const p of posts) writePage('posts', p.slug, t.postPage(p, pages));
  for (const page of pages) writePage(page.slug, t.contentPage(page, pages));
  writePage('tags', t.tagsIndexPage(tags, pages));
  for (const tag of tags) writePage('tags', tag.slug, t.tagPage(tag, pages));
  writeFileSync(join(distDir, 'feed.xml'), t.feedXml(posts.slice(0, 20)));
  writeFileSync(join(distDir, 'blog.css'), readFileSync(join(srcDir, 'blog.css')));
  if (existsSync(assetsDir)) {
    cpSync(assetsDir, join(distDir, 'assets'), {
      recursive: true,
      filter: (file) => basename(file) !== '.gitkeep',
    });
  }
  console.log(`[blog] built ${posts.length} post(s), ${pages.length} page(s), ${tags.length} tag(s) -> dist/`);
}

// ---------- dev server (watch mode) ----------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function serve(port) {
  const server = http.createServer((req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, `http://localhost:${port}`).pathname);
    } catch {
      res.writeHead(400).end('Bad request');
      return;
    }
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    const resolved = resolve(distDir, '.' + urlPath);
    if (!resolved.startsWith(resolve(distDir) + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    try {
      let file = resolved;
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      const data = readFileSync(file);
      const ext = file.slice(file.lastIndexOf('.'));
      res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  server.listen(port, () => console.log(`[blog] serving at http://localhost:${port}`));
}

// ---------- entrypoint ----------

if (process.argv.includes('--watch')) {
  await build();
  serve(4173);
  let timer;
  for (const dir of [postsDir, srcDir]) {
    watch(dir, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          await build();
        } catch (err) {
          console.error('[blog] rebuild failed:', err.message);
        }
      }, 150);
    });
  }
} else {
  await build();
}
