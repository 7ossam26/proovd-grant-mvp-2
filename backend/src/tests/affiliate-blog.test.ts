/**
 * Reading a blog (2026-11-19): its feed, its posts, and each post as plain
 * readable text. No network: a stand-in answers for the open web, with pages
 * and feeds written the way WordPress, Substack, Ghost and older hand-made
 * sites write them.
 */

import { describe, expect, it } from 'vitest';
import {
  decodeEntities,
  feedLinks,
  htmlToBlocks,
  knownFeed,
  looksLikeFeed,
  lookupBlog,
  readArticle,
  readFeed,
  readPost,
  textOf,
  withinLimits,
} from '../affiliates/blog.js';
import type { WebGet } from '../affiliates/public-web.js';

/** A stand-in for the open web: answers the addresses it is given, and says what was asked. */
function sites(pages: Record<string, { type: string | null; body: string | Buffer; charset?: string }>): { web: WebGet; asked: string[] } {
  const asked: string[] = [];
  const web: WebGet = async (url) => {
    asked.push(url);
    const page = pages[url];
    return page ? { url, type: page.type, charset: page.charset ?? null, bytes: Buffer.isBuffer(page.body) ? page.body : Buffer.from(page.body) } : null;
  };
  return { web, asked };
}

const words = (count: number, word = 'saving') => Array.from({ length: count }, (_, at) => `${word}${at % 7}`).join(' ');

describe('a post’s markup, as readable text', () => {
  it('keeps headings, paragraphs, lists, quotes and code, as words only', () => {
    const html = `<article>
      <h1>Budgeting on a student loan</h1>
      <p>Rent comes first.<br>Then food.</p>
      <p>Fish &amp; chips cost &pound;5 &mdash; or &#8364;6, &eacute;tudiant.</p>
      <h2>What to cut</h2>
      <ul><li>Takeaways</li><li>Subscriptions <ul><li>Music</li></ul></li></ul>
      <ol><li>Open a budget</li><li>Stick to it</li></ol>
      <blockquote><p>Every pound has a job.</p></blockquote>
      <pre><code>rent = 600
food = 200</code></pre>
      <p>Old pages wrote paragraphs<br><br>with blank lines between them.</p>
    </article>`;
    expect(htmlToBlocks(html)).toEqual([
      { kind: 'heading', text: 'Budgeting on a student loan' },
      { kind: 'paragraph', text: 'Rent comes first.\nThen food.' },
      { kind: 'paragraph', text: 'Fish & chips cost £5 — or €6, étudiant.' },
      { kind: 'heading', text: 'What to cut' },
      { kind: 'bullet', text: 'Takeaways' },
      { kind: 'bullet', text: 'Subscriptions' },
      { kind: 'bullet', text: 'Music' },
      { kind: 'number', text: 'Open a budget' },
      { kind: 'number', text: 'Stick to it' },
      { kind: 'quote', text: 'Every pound has a job.' },
      { kind: 'code', text: 'rent = 600\nfood = 200' },
      { kind: 'paragraph', text: 'Old pages wrote paragraphs' },
      { kind: 'paragraph', text: 'with blank lines between them.' },
    ]);
  });

  it('leaves out a page’s furniture and anything that is not words', () => {
    const html = `<div>
      <script>document.write('<p>not this</p>')</script>
      <style>p { color: red }</style>
      <nav><a href="/">Home</a></nav>
      <p>The post itself.</p>
      <div class="sharedaddy sd-sharing-enabled"><p>Share this on everything</p></div>
      <div class="share-buttons"><p>Facebook Twitter</p></div>
      <section id="comments"><p>Great post!</p></section>
      <p>Subscribe now</p>
      <p>Tags: money, students</p>
      <figure><img src="a.jpg"><figcaption>A wallet</figcaption></figure>
      <p hidden>Hidden words</p>
      <p style="display:none">Hidden too</p>
      <iframe src="https://evil.example"><p>framed</p></iframe>
      <svg><text>drawn</text></svg>
      <p>·</p>
      <p>The end.</p>
    </div>`;
    expect(htmlToBlocks(html)).toEqual([
      { kind: 'paragraph', text: 'The post itself.' },
      { kind: 'paragraph', text: 'The end.' },
    ]);
  });

  it('never throws, whatever the markup', () => {
    for (const broken of ['<p>unclosed <b>bold', '</div></p>text<', '<p a="b>c">d', '<!-- open comment', '<![CDATA[ raw', 'a < b > c', '']) {
      expect(() => htmlToBlocks(broken), broken).not.toThrow();
    }
    expect(htmlToBlocks('a < b and c > d')).toEqual([{ kind: 'paragraph', text: 'a < b and c > d' }]);
  });

  it('reads the characters a page escapes, and leaves alone what is not one', () => {
    expect(decodeEntities('AT&amp;T &lt;3 &rsquo;s &#x1F600; &#0; &bogus; &copy')).toBe('AT&T <3 ’s 😀 � &bogus; &copy');
  });

  it('keeps a post within what a showcase holds, and says when it ran on', () => {
    const many = Array.from({ length: 700 }, (_, at) => ({ kind: 'paragraph' as const, text: `Paragraph ${at}.` }));
    const kept = withinLimits(many);
    expect(kept.body).toHaveLength(600);
    expect(kept.cut).toBe(true);
    const long = withinLimits([{ kind: 'paragraph', text: 'x'.repeat(7000) }]);
    expect(long.body[0]!.text).toHaveLength(6000);
    expect(long.body[0]!.text.endsWith('…')).toBe(true);
    expect(long.cut).toBe(true);
    expect(withinLimits([{ kind: 'paragraph', text: 'Short.' }])).toEqual({ body: [{ kind: 'paragraph', text: 'Short.' }], cut: false });
  });
});

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/">
<channel><title>Maya Speaks</title><link>https://mayaspeaks.example</link>
<item><title>Older &amp; wiser</title><link>https://mayaspeaks.example/older</link><pubDate>Sat, 18 Oct 2026 09:00:00 GMT</pubDate><description>&lt;p&gt;An escaped post.&lt;/p&gt;</description></item>
<item><title><![CDATA[Budgeting on a student loan]]></title><link>https://mayaspeaks.example/budgeting?utm_source=rss</link><pubDate>Sat, 01 Nov 2026 09:00:00 GMT</pubDate>
<description>Rent first…</description>
<content:encoded><![CDATA[<p>Rent comes first.</p><p>${words(60)}</p>]]></content:encoded>
<media:content url="https://mayaspeaks.example/wallet.jpg" medium="image"/></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Dev Notes</title>
<entry><title type="html">Hooks &amp;amp; you</title><link rel="alternate" href="https://devnotes.example/hooks/"/><published>2026-09-18T10:00:00Z</published>
<content type="html">&lt;p&gt;Hooks let you…&lt;/p&gt;&lt;img src="/hooks.png"&gt;</content></entry>
</feed>`;

describe('a blog’s feed', () => {
  it('reads an RSS feed’s posts, newest first, with their dates, text and pictures', () => {
    expect(readFeed(RSS, 'https://mayaspeaks.example/feed/')).toEqual({
      title: 'Maya Speaks',
      items: [
        {
          url: 'https://mayaspeaks.example/budgeting?utm_source=rss',
          title: 'Budgeting on a student loan',
          publishedAt: '2026-11-01T09:00:00.000Z',
          html: `<p>Rent comes first.</p><p>${words(60)}</p>`,
          cover: 'https://mayaspeaks.example/wallet.jpg',
        },
        { url: 'https://mayaspeaks.example/older', title: 'Older & wiser', publishedAt: '2026-10-18T09:00:00.000Z', html: '<p>An escaped post.</p>', cover: null },
      ],
    });
  });

  it('reads an Atom feed, its escaped titles and the first picture in a post', () => {
    expect(readFeed(ATOM, 'https://devnotes.example/atom.xml')).toEqual({
      title: 'Dev Notes',
      items: [{ url: 'https://devnotes.example/hooks/', title: 'Hooks & you', publishedAt: '2026-09-18T10:00:00.000Z', html: '<p>Hooks let you…</p><img src="/hooks.png">', cover: 'https://devnotes.example/hooks.png' }],
    });
    expect(readFeed('<html><body>not a feed</body></html>', 'https://x.example/')).toBeNull();
    expect(looksLikeFeed(null, RSS)).toBe(true);
    expect(looksLikeFeed('application/atom+xml', '')).toBe(true);
    expect(looksLikeFeed('text/html', '<!doctype html><html>')).toBe(false);
  });

  it('finds the feeds a page names for readers, never its comments, and the ones a platform keeps', () => {
    const head = `<link rel="alternate" type="application/rss+xml" title="Maya Speaks" href="/feed/">
      <link rel="alternate" type="application/rss+xml" title="Maya Speaks » Comments Feed" href="/comments/feed/">
      <link rel="alternate" type="application/atom+xml" href="https://mayaspeaks.example/atom.xml">
      <link rel="alternate" type="application/rss+xml" href="http://localhost/feed">
      <link rel="stylesheet" href="/style.css">`;
    expect(feedLinks(head, 'https://mayaspeaks.example/some/page')).toEqual(['https://mayaspeaks.example/feed/', 'https://mayaspeaks.example/atom.xml']);
    expect(knownFeed('https://medium.com/@maya?source=x')).toBe('https://medium.com/feed/@maya');
    expect(knownFeed('https://maya.substack.com/p/budgeting')).toBe('https://maya.substack.com/feed');
    expect(knownFeed('https://mayaspeaks.example/')).toBeNull();
  });

  it('reads a page’s text in the encoding it says it is in', () => {
    const latin = Buffer.from('<p>caf\xe9</p>', 'latin1');
    expect(textOf({ url: 'https://x.example/', type: 'text/html', charset: 'iso-8859-1', bytes: latin })).toBe('<p>café</p>');
    expect(textOf({ url: 'https://x.example/', type: 'text/html', bytes: Buffer.concat([Buffer.from('<meta charset="windows-1252">'), latin]) })).toContain('café');
    expect(textOf({ url: 'https://x.example/', type: 'text/html', bytes: Buffer.from('<p>café</p>') })).toBe('<p>café</p>');
  });
});

const POST_PAGE = `<!doctype html><html><head>
<meta property="og:title" content="Budgeting on a student loan | Maya Speaks">
<meta property="og:site_name" content="Maya Speaks">
<meta property="og:image" content="/wallet.jpg">
<meta property="og:type" content="article">
<meta property="article:published_time" content="2026-11-01T09:00:00Z">
<link rel="alternate" type="application/rss+xml" href="/feed/">
<script>var x = '<div class="entry-content">not this</div>';</script>
</head><body>
<nav><a>Home</a> <a>About</a></nav>
<header><h1>Budgeting on a student loan</h1></header>
<div class="layout">
  <div class="entry-content">
    <p>November 1, 2026</p>
    <p>Rent comes first. ${words(80)}</p>
    <div class="inner"><p>Then food. ${words(40, 'food')}</p></div>
  </div>
  <aside class="sidebar"><p>Popular posts ${words(300, 'popular')}</p></aside>
</div>
<footer>© Maya</footer>
</body></html>`;

describe('the writing on a post’s page', () => {
  it('is found where the blog’s theme keeps it, without the page around it', () => {
    const read = readArticle(POST_PAGE, 'https://mayaspeaks.example/budgeting');
    expect(read).toMatchObject({
      title: 'Budgeting on a student loan | Maya Speaks',
      site: 'Maya Speaks',
      publishedAt: '2026-11-01T09:00:00.000Z',
      cover: 'https://mayaspeaks.example/wallet.jpg',
      article: true,
      loose: false,
      listing: false,
      feeds: ['https://mayaspeaks.example/feed/'],
    });
    // The date line under the title is said by the page around it, and the sidebar is not the post.
    expect(read.blocks.map((block) => block.text.split(' ')[0])).toEqual(['Rent', 'Then']);
    expect(JSON.stringify(read.blocks)).not.toMatch(/popular|not this|Home/);
  });

  it('takes the page’s own copy of the article’s text where its markup gives much less', () => {
    const page = `<html><head><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', name: 'Club' }, { '@type': 'BlogPosting', headline: 'Our spring fair', datePublished: '2026-04-02', articleBody: `First line of the fair.\n\n${words(120, 'fair')}` }] })}</script></head>
      <body><div id="app"><p>Loading…</p></div></body></html>`;
    const read = readArticle(page, 'https://club.example/fair');
    expect(read).toMatchObject({ title: 'Our spring fair', publishedAt: '2026-04-02T00:00:00.000Z', article: true });
    expect(read.blocks).toEqual([{ kind: 'paragraph', text: 'First line of the fair.' }, { kind: 'paragraph', text: words(120, 'fair') }]);
  });
});

describe('a blog, read from one of its pages or from its feed', () => {
  it('lists its latest posts from the feed its page names', async () => {
    const { web, asked } = sites({ 'https://mayaspeaks.example/feed/': { type: 'application/rss+xml', body: RSS } });
    const page = { url: 'https://mayaspeaks.example/', type: 'text/html', bytes: Buffer.from(POST_PAGE) };
    expect(await lookupBlog(page, web)).toEqual({
      name: 'Maya Speaks',
      feed: 'https://mayaspeaks.example/feed/',
      posts: [
        { url: 'https://mayaspeaks.example/budgeting?utm_source=rss', title: 'Budgeting on a student loan', publishedAt: '2026-11-01T09:00:00.000Z', excerpt: 'Rent comes first.', cover: 'https://mayaspeaks.example/wallet.jpg' },
        { url: 'https://mayaspeaks.example/older', title: 'Older & wiser', publishedAt: '2026-10-18T09:00:00.000Z', excerpt: 'An escaped post.', cover: null },
      ],
    });
    expect(asked).toEqual(['https://mayaspeaks.example/feed/']);
  });

  it('reads a feed given as the link itself, and a platform’s feed its page does not name', async () => {
    const asFeed = await lookupBlog({ url: 'https://devnotes.example/atom.xml', type: 'application/atom+xml', bytes: Buffer.from(ATOM) }, sites({}).web);
    expect(asFeed).toMatchObject({ name: 'Dev Notes', feed: 'https://devnotes.example/atom.xml', posts: [{ title: 'Hooks & you' }] });
    const substack = sites({ 'https://maya.substack.com/feed': { type: 'application/xml', body: RSS } });
    const found = await lookupBlog({ url: 'https://maya.substack.com/', type: 'text/html', bytes: Buffer.from('<html><title>Maya</title><body>app</body></html>') }, substack.web);
    expect(found).toMatchObject({ feed: 'https://maya.substack.com/feed', posts: [{ title: 'Budgeting on a student loan' }, { title: 'Older & wiser' }] });
  });

  it('offers a page with no feed as one post only where it says it is one', async () => {
    // A post of 150 words or more: fewer is a teaser, not one to choose.
    const long = POST_PAGE.replace('<link rel="alternate" type="application/rss+xml" href="/feed/">', '').replace(words(80), words(200));
    const page = { url: 'https://mayaspeaks.example/budgeting', type: 'text/html', bytes: Buffer.from(long) };
    expect(await lookupBlog(page, sites({}).web)).toMatchObject({ feed: null, posts: [{ url: 'https://mayaspeaks.example/budgeting', title: 'Budgeting on a student loan | Maya Speaks' }] });
    const short = { ...page, bytes: Buffer.from(POST_PAGE.replace('<link rel="alternate" type="application/rss+xml" href="/feed/">', '')) };
    expect(await lookupBlog(short, sites({}).web)).toMatchObject({ feed: null, posts: [] });
    const front = { url: 'https://mayaspeaks.example/', type: 'text/html', bytes: Buffer.from(`<html><body><div class="post"><p>${words(200)}</p></div></body></html>`) };
    expect(await lookupBlog(front, sites({}).web)).toEqual({ name: null, feed: null, posts: [] });
  });
});

describe('one post, read whole', () => {
  const LOOSE_PAGE = `<html><head><title>Budgeting on a student loan</title></head><body><div><h1>Maya Speaks</h1><ul><li>Home</li><li>About</li></ul>
    <p>${words(30)}</p><p>${words(200, 'menu')}</p></div></body></html>`;

  it('takes its blog’s feed’s copy, where the page’s writing could only be found among its menus', async () => {
    const { web } = sites({
      'https://mayaspeaks.example/budgeting': { type: 'text/html', body: LOOSE_PAGE },
      'https://mayaspeaks.example/feed/': { type: 'application/rss+xml', body: RSS },
    });
    const read = await readPost('https://mayaspeaks.example/budgeting', 'https://mayaspeaks.example/feed/', web);
    expect(read).toEqual({
      ok: true,
      post: {
        url: 'https://mayaspeaks.example/budgeting?utm_source=rss',
        title: 'Budgeting on a student loan',
        site: 'Maya Speaks',
        publishedAt: '2026-11-01T09:00:00.000Z',
        cover: 'https://mayaspeaks.example/wallet.jpg',
        body: [{ kind: 'paragraph', text: 'Rent comes first.' }, { kind: 'paragraph', text: words(60) }],
        cut: false,
      },
    });
  });

  it('takes the page’s own writing where the feed carries only its opening', async () => {
    const summary = RSS.replace(/<content:encoded>[\s\S]*?<\/content:encoded>/, '').replace('<description>Rent first…</description>', '<description>Rent first, then food, then the rest of it…</description>');
    const { web } = sites({
      'https://mayaspeaks.example/budgeting': { type: 'text/html', body: POST_PAGE },
      'https://mayaspeaks.example/feed/': { type: 'application/rss+xml', body: summary },
    });
    const read = await readPost('https://mayaspeaks.example/budgeting', 'https://mayaspeaks.example/feed/', web);
    expect(read.ok && read.post.body.map((block) => block.text.split(' ')[0])).toEqual(['Rent', 'Then']);
    expect(read.ok && read.post.title).toBe('Budgeting on a student loan');
  });

  it('reads a post by its address alone, and refuses what is not one', async () => {
    const { web, asked } = sites({
      'https://mayaspeaks.example/budgeting': { type: 'text/html', body: POST_PAGE },
      'https://mayaspeaks.example/': { type: 'text/html', body: `<html><body>${Array.from({ length: 4 }, () => `<article><p>${words(60)}</p></article>`).join('')}</body></html>` },
      'https://mayaspeaks.example/short': { type: 'text/html', body: '<html><body><p>Just a line.</p></body></html>' },
    });
    expect(await readPost('https://mayaspeaks.example/budgeting', null, web)).toMatchObject({ ok: true, post: { title: 'Budgeting on a student loan | Maya Speaks', site: 'Maya Speaks', cut: false } });
    expect(await readPost('https://mayaspeaks.example/', null, web)).toMatchObject({ ok: false, code: 'not_a_post' });
    expect(await readPost('https://mayaspeaks.example/short', null, web)).toMatchObject({ ok: false, code: 'unreadable', message: 'Proovd could not find the writing on that page.' });
    expect(await readPost('https://mayaspeaks.example/gone', null, web)).toMatchObject({ ok: false, code: 'unreadable', message: 'That page could not be read.' });
    // Nowhere the server may not go, and nothing that is not a whole web address, is asked for.
    const before = asked.length;
    for (const address of ['http://localhost/post', 'http://127.0.0.1/post', 'http://169.254.169.254/latest', 'http://10.0.0.5/post', 'file:///etc/passwd', '/relative/post', 'not an address', 42, null]) {
      expect(await readPost(address, null, web), String(address)).toMatchObject({ ok: false, code: 'invalid_value' });
    }
    expect(asked.length).toBe(before);
    // A feed that points somewhere private is not read either.
    await readPost('https://mayaspeaks.example/budgeting', 'http://127.0.0.1/feed', web);
    expect(asked).not.toContain('http://127.0.0.1/feed');
  });
});
