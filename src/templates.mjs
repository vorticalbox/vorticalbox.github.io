/**
 * HTML templates for the blog. Each function takes plain data and returns a
 * string. scripts/build.mjs imports this file and writes the results to dist/.
 */

export const SITE = {
  name: 'vorticalbox',
  url: 'https://vorticalbox.github.io',
  description: 'Notes from vorticalbox. Markdown files in git, no CMS.',
};

/** Header links: one per page in src/pages/, then the links the build always writes. */
function navLinks(pages) {
  return [...pages.map((p) => ({ label: p.title, href: `/${p.slug}/` })), { label: 'Tags', href: '/tags/' }, { label: 'RSS', href: '/feed.xml' }];
}

// ---------- helpers ----------

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function slugify(text) {
  const base = String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'post';
}

const fmtDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const isoDay = (d) => d.toISOString().slice(0, 10);

const tagLink = (tag) => `<a href="/tags/${slugify(tag)}/">${esc(tag)}</a>`;

// ---------- shared pieces ----------

function layout({ title, description, bodyClass = '', content, pages = [], current = '' }) {
  const nav = navLinks(pages)
    .map(({ label, href }) => `<a href="${esc(href)}"${href === current ? ' aria-current="page"' : ''}>${esc(label)}</a>`)
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="theme-color" content="#102c3b" />
<meta name="description" content="${esc(description)}" />
<link rel="stylesheet" href="/blog.css" />
<link rel="alternate" type="application/rss+xml" title="${SITE.name}" href="/feed.xml" />
<title>${esc(title)}</title>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<header class="site-head">
  <a class="brand" href="/">${SITE.name}</a>
  <nav aria-label="Site">${nav}</nav>
</header>
${content}
<footer>Vorticalbox</footer>
</body>
</html>
`;
}

function entryList(posts) {
  const items = posts
    .map(
      (p) => `
    <li>
      <a href="/posts/${p.slug}/">
        <time class="entry-date" datetime="${isoDay(p.date)}">${fmtDate.format(p.date)}</time>
        <span class="entry-title">${esc(p.title)}</span>
        ${p.description ? `<p class="entry-desc">${esc(p.description)}</p>` : ''}
      </a>
    </li>`,
    )
    .join('');
  return `<ul>${items}</ul>`;
}

// ---------- pages ----------

export function homePage(posts, pages = []) {
  return layout({
    pages,
    title: SITE.name,
    description: SITE.description,
    bodyClass: 'home-page',
    content: `<main class="home">
  <p class="eyebrow">VORTICALBOX.GITHUB.IO</p>
  <h1>Hello, world.</h1>
  <p class="lede">Notes I want to keep. Posts are markdown files in git, and the site is plain HTML.</p>
  <a class="btn" href="https://github.com/vorticalbox" target="_blank" rel="noopener">GitHub <span aria-hidden="true">→</span></a>
  ${posts.length ? `<section class="entries"><h2 class="eyebrow">Entries</h2>${entryList(posts)}</section>` : ''}
</main>`,
  });
}

export function postPage(p, pages = []) {
  const reading = Math.max(1, Math.round(p.wordCount / 200));
  return layout({
    pages,
    title: `${p.title} · ${SITE.name}`,
    description: p.description || SITE.description,
    bodyClass: 'post',
    content: `<main class="article">
  ${p.tags.length ? `<p class="tags">${p.tags.map(tagLink).join(' · ')}</p>` : ''}
  <h1>${esc(p.title)}</h1>
  <p class="meta"><time datetime="${isoDay(p.date)}">${fmtDate.format(p.date)}</time><span aria-hidden="true">·</span>~${reading} min read</p>
  <div class="prose">${p.bodyHtml}</div>
</main>`,
  });
}

/** A standalone markdown page such as /about/. */
export function contentPage(page, pages = []) {
  return layout({
    pages,
    current: `/${page.slug}/`,
    title: `${page.title} · ${SITE.name}`,
    description: page.description || SITE.description,
    bodyClass: 'post',
    content: `<main class="article">
  <h1>${esc(page.title)}</h1>
  <div class="prose page-body">${page.bodyHtml}</div>
</main>`,
  });
}

/** tags: [{ name, slug, posts }] sorted for display. */
export function tagsIndexPage(tags, pages = []) {
  const list = tags.length
    ? `<ul class="tag-list">${tags
        .map(
          (t) =>
            `<li><a href="/tags/${t.slug}/"><span class="tag-name">${esc(t.name)}</span><span class="tag-count">${t.posts.length}</span></a></li>`,
        )
        .join('')}</ul>`
    : '<p class="lede">No tags yet.</p>';
  return layout({
    pages,
    current: '/tags/',
    title: `Tags · ${SITE.name}`,
    description: `Posts by tag on ${SITE.name}.`,
    bodyClass: 'post',
    content: `<main class="article">
  <p class="tags">Browse</p>
  <h1>Tags</h1>
  ${list}
</main>`,
  });
}

export function tagPage(tag, pages = []) {
  return layout({
    pages,
    title: `${tag.name} · Tags · ${SITE.name}`,
    description: `Posts tagged ${tag.name} on ${SITE.name}.`,
    bodyClass: 'post',
    content: `<main class="article">
  <p class="tags"><a href="/tags/">Tags</a></p>
  <h1>${esc(tag.name)}</h1>
  <section class="entries">${entryList(tag.posts)}</section>
</main>`,
  });
}

export function feedXml(posts) {
  const items = posts
    .map(
      (p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${SITE.url}/posts/${p.slug}/</link>
      <guid isPermaLink="true">${SITE.url}/posts/${p.slug}/</guid>
      <pubDate>${p.date.toUTCString()}</pubDate>
      ${p.description ? `<description>${esc(p.description)}</description>` : ''}
    </item>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${SITE.name}</title>
    <link>${SITE.url}</link>
    <description>${esc(SITE.description)}</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}
