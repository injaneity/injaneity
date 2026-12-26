import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import { runnerImport } from 'vite';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { aliases, describeDocument, discoveryFiles, escapeHtml, headMetadata, postsByDate, renderPostIndex, site, versioned } from './site-metadata.mjs';
import { parseFrontmatter, formatDate, renderMarkdown, ditherFilter, visit } from '../src/lib/markdown.mjs';

const indexMarker = '<!-- posts -->';
const primary = '<nav class="reader-footer" aria-label="Primary"><a href="/">about me</a><span aria-hidden="true">·</span><a href="/#writing">writing</a><span aria-hidden="true">·</span><a href="/#experience">experience</a></nav>';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'src/content');
const distDir = path.join(root, 'dist');

function markdownMirror(content, document) {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkStringify);
  const tree = processor.parse(content);
  const absolute = (url) => {
    const clean = url.replace(/^(!|%21)/, '');
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(clean) && !clean.endsWith('.md')) return `https://${clean}`;
    return new URL(clean, document.url).href;
  };
  visit(tree, (node) => {
    if (['link', 'image', 'definition'].includes(node.type)) node.url = absolute(node.url);
    if (node.type === 'html') node.value = node.value.replace(/\b(src|href|poster)="(\/[^\"]*)"/g,
      (_, attribute, url) => `${attribute}="${absolute(url)}"`);
  });
  return `<!-- Canonical: ${document.url} -->\n<!-- Author: Zane Chee -->\n${document.metadata.created ? `<!-- Published: ${document.metadata.created} -->\n` : ''}\n${processor.stringify(tree)}`;
}


async function assetTags() {
  const builtIndex = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
  return [...builtIndex.matchAll(/<(?:script|link)\b[^>]*>(?:<\/script>)?/g)].map((match) => match[0]).join('\n    ');
}

// The lit doorway. Each article has its own shadow, drawn in src/doorway/shadows.ts;
// an article without one yet gets plain daylight.
const doorwayDir = path.join(root, 'public/doorway');
const shadowOf = (document) => (existsSync(path.join(doorwayDir, `${document.slug}.webp`)) ? document.slug : null);
const doorway = (className, picture, live = '') => `<div class="doorway ${className}"${live} aria-hidden="true"><div class="doorway-picture"><img src="${versioned(`/doorway/${picture}.webp`)}" alt="" width="1000" height="1000" fetchpriority="high"></div></div>`;
const { module: { default: shadows, rayOf, sceneOf } } = await runnerImport(path.join(root, 'src/doorway/shadows.ts'), { root, configFile: false, logLevel: 'error' });
// The colour of that light, for what the page highlights. Pages without a doorway keep the one in theme.css.
const rayStyle = (document) => {
  const shadow = shadowOf(document);
  return ['profile', 'article'].includes(document.kind) ? ` style="--ray: ${rayOf(shadow ? sceneOf(shadow, 1) : sceneOf('daylight', 0))}"` : '';
};
const thrown = (name) => (name in shadows ? ` data-shadow="${name}"` : '');
// Of articles' own pages, only those whose shadow moves need the light itself.
const moving = (name) => (name in shadows && JSON.stringify(sceneOf(name, 1, 9.1)) !== JSON.stringify(sceneOf(name, 1)) ? thrown(name) : '');
const external = (href) => (/^https?:/.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '');

// The writing and the experience are parts of the home page. Their own pages stay, as the place where they are edited.
const textOf = (node) => node.value ?? (node.children || []).map(textOf).join('');
const parse = (content) => unified().use(remarkParse).use(remarkGfm).parse(content);
function landingWriting(documents) {
  const index = documents.find((document) => document.kind === 'index'), more = [];
  visit(parse(index.content.split(indexMarker)[1] ?? ''), (node) => { if (node.type === 'link') more.push(node); });
  return `<nav class="landing-part landing-writing" id="writing" aria-labelledby="landing-writing" data-source="${index.href}"><h2 id="landing-writing">Writing</h2>${postsByDate(documents).map((post) =>
    `<a href="${post.href}"${thrown(post.slug)}>${escapeHtml(post.title)}${post.metadata.created ? `<small>${escapeHtml(formatDate(post.metadata.created))}</small>` : ''}</a>`).join('')}${more.length ? `<p class="landing-more">${more.map((link) =>
    `<a href="${escapeHtml(link.url)}"${external(link.url)}>${escapeHtml(textOf(link))}</a>`).join('')}</p>` : ''}</nav>`;
}
// Each `### Role, [Company](link)` with its `######` line of dates and what follows. The company comes first here.
async function landingExperience(documents) {
  const source = documents.find((document) => document.slug === '01-experience'), jobs = [];
  for (const node of parse(source.content).children) {
    if (node.type === 'heading' && node.depth === 3) jobs.push({ heading: node, body: [] });
    else if (jobs.length && node.type === 'heading' && node.depth === 6) jobs.at(-1).dates = textOf(node);
    else if (jobs.length && node.type !== 'thematicBreak') jobs.at(-1).body.push(source.content.slice(node.position.start.offset, node.position.end.offset));
  }
  const entries = await Promise.all(jobs.map(async ({ heading, dates, body }) => {
    const link = heading.children.find((node) => node.type === 'link'), title = textOf(heading), company = link ? textOf(link) : title.split(', ').at(-1);
    const role = title.replace(company, '').replace(/,\s*$/, ''), name = company.replace(/\(.*?\)/, '').trim().toLowerCase().replace(/[^a-z\d]+/g, '-');
    return `<article${thrown(name)}><h3>${link ? `<a href="${escapeHtml(link.url)}"${external(link.url)}>${escapeHtml(company)}</a>` : escapeHtml(company)}</h3><small>${[role, ...(dates ?? '').split(' · ')].filter(Boolean).map((part) => `<span>${escapeHtml(part)}</span>`).join(' · ')}</small>${await renderMarkdown(body.join('\n\n'))}</article>`;
  }));
  return `<section class="landing-part landing-experience" id="experience" aria-labelledby="landing-experience" data-source="${source.href}"><h2 id="landing-experience">Experience</h2>${entries.join('')}</section>`;
}

function pageHtml({ document, documents, article, assets, parts }) {
  const { title } = document, home = document.kind === 'profile', shadow = shadowOf(document);
  return `<!doctype html>
<html lang="en"${rayStyle(document)}>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}${home ? '' : ' · zanechee.dev'}</title>
    <style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>
    ${headMetadata(document, documents)}
    ${assets}
  </head>
  <body data-page-slug="${escapeHtml(document.slug)}">
    <a class="skip-link" href="#main-content">skip to content</a>
    ${home ? doorway('doorway-open', 'daylight') : ''}
    <div class="site-shell">
      <div class="eink-page">
        <header class="reader-header" data-reader-header><p class="reader-header-metadata"><a href="/" rel="author">⎇ zanechee.dev</a></p></header>
        <main id="main-content" class="article-frame" tabindex="-1" aria-label="${escapeHtml(title)}">${home ? `<div class="landing-open"></div>` : document.kind === 'article' ? doorway('doorway-top', shadow ? shadow : 'daylight', moving(shadow)) : ''}<article class="reader-content" data-reader-content>${article}</article>${home ? parts : ''}</main>
        ${primary}
      </div>
    </div>
    ${ditherFilter()}
  </body>
</html>`;
}

async function main() {
  const files = (await fs.readdir(contentDir)).filter((file) => file.endsWith('.md')).sort();
  const documents = await Promise.all(files.map(async (file) => {
    const slug = file.replace(/\.md$/, '');
    const raw = await fs.readFile(path.join(contentDir, file), 'utf8');
    const parsed = parseFrontmatter(raw);
    return describeDocument({
      slug,
      raw,
      ...parsed,
    });
  }));
  const assets = await assetTags(), parts = landingWriting(documents) + await landingExperience(documents);
  await fs.writeFile(path.join(distDir, '404.html'), `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>page not found · zanechee.dev</title>${assets}</head>
<body><div class="site-shell"><div class="eink-page">
<header class="reader-header"><p class="reader-header-metadata"><a href="/">⎇ zanechee.dev</a></p></header>
<main class="article-frame"><article class="reader-content" data-reader-content><h1>page not found</h1><p>this page does not exist. <a href="/">back to the blog</a>.</p></article></main>
${primary}
</div></div>${ditherFilter()}</body></html>`);
  // Raw page source is public (the repository is too), so anyone can edit a page in place.
  const sourceDir = path.join(distDir, 'source');
  await fs.mkdir(sourceDir, { recursive: true });
  await fs.writeFile(path.join(sourceDir, 'index.json'), JSON.stringify(documents.map(({ slug, title }) => ({ slug, title }))));
  for (const document of documents) await fs.writeFile(path.join(sourceDir, `${document.slug}.md`), document.raw);
  const editorDir = path.join(distDir, 'editor');
  const editorHtml = await fs.readFile(path.join(editorDir, 'index.html'), 'utf8');
  await fs.writeFile(path.join(editorDir, 'index.html'), editorHtml.replace('<!-- ink-filter -->', ditherFilter()));
  const signinFile = path.join(distDir, 'signin', 'index.html');
  await fs.writeFile(signinFile, (await fs.readFile(signinFile, 'utf8')).replace('<!-- ink-filter -->', ditherFilter()));

  await fs.rm(path.join(distDir, 'index.html'), { force: true });
  for (const document of documents) {
    const content = document.kind === 'index'
      ? document.content.replace(indexMarker, renderPostIndex(documents, formatDate))
      : document.content;
    if (document.kind === 'index' && !document.content.includes(indexMarker)) throw new Error('Writing index is missing its posts marker');
    let article = await renderMarkdown(content, document.metadata);
    if (document.kind === 'article') article += '<nav class="article-navigation" aria-label="More writing"><a href="/#writing">all writing</a> · <a href="/" rel="author">about the author</a></nav>';
    const html = pageHtml({ document, documents, article, assets, parts });
    const outDir = document.slug === '00-landing' ? distDir : path.join(distDir, document.slug);
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(outDir, 'index.html'), html);
    const markdown = document.kind === 'index' ? document.content.replace(indexMarker,
      postsByDate(documents).map((post) => `- [${post.title}](${post.url})${post.metadata.created ? ` — ${post.metadata.created}` : ''}`).join('\n')) : document.content;
    await fs.writeFile(path.join(distDir, document.markdownHref.slice(1)), markdownMirror(markdown, document));
  }
  for (const [file, content] of Object.entries(discoveryFiles(documents))) await fs.writeFile(path.join(distDir, file), content);
  for (const [from, to] of Object.entries(aliases)) {
    const directory = path.join(distDir, from.slice(1));
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Article moved</title><meta name="robots" content="noindex"><link rel="canonical" href="${site.url}${to}"><meta http-equiv="refresh" content="0;url=${to}"></head><body><a href="${to}">Read the article</a></body></html>`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
