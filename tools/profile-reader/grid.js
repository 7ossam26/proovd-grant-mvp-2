// Runs in an isolated browser world in a new tab, on the single requested profile.
async function readProfileGrid(requestedUrl, report, interactive = false) {
  const target = new URL(requestedUrl);
  const platform = target.hostname.endsWith('tiktok.com') ? 'tiktok' : 'instagram';
  const handle = target.pathname.split('/').filter(Boolean)[0].replace(/^@/, '').toLowerCase();
  const sameProfile = () => location.hostname === target.hostname &&
    location.pathname.replace(/\/+$/, '').toLowerCase() === target.pathname.replace(/\/+$/, '').toLowerCase();
  const posts = new Map();
  const exactViews = new Map();
  const seenMarkup = new WeakMap();
  let totalPosts = null;
  let accountId = null;
  let verificationRequired = false;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const order = id => platform === 'tiktok' ? BigInt(id) :
    [...id].reduce((value, char) => value * 64n + BigInt(alphabet.indexOf(char)), 0n);
  const numberText = raw => /^\s*([\d,]+(?:\.\d+)?\s*[KMB]?)\s*(?:views?|plays?|followers?)?\s*$/i.exec(raw || '')?.[1]?.trim() || null;
  const viewCount = raw => {
    const text = numberText(raw);
    if (!text) return null;
    const scale = { K: 1e3, M: 1e6, B: 1e9 };
    return Math.round(parseFloat(text.replaceAll(',', '')) * (scale[text.toUpperCase().at(-1)] || 1));
  };
  function followers() {
    if (platform === 'tiktok') return numberText(document.querySelector('[data-e2e="followers-count"]')?.textContent);
    const link = [...document.querySelectorAll('header a[href*="/followers"],main a[href*="/followers"]')]
      .find(a => new URL(a.href).pathname.toLowerCase() === '/' + handle + '/followers/');
    if (link) return numberText(link.querySelector('[title]')?.title) || numberText(link.textContent);
    const meta = document.querySelector('meta[property="og:description"]')?.content;
    return /([\d,.]+\s*[KMB]?)\s+followers/i.exec(meta || '')?.[1] || null;
  }
  function readPublicVideoMarkup() {
    // Standard VideoObject markup on public pages can contain exact plays even when a tile rounds to K/M.
    function visit(item) {
      if (Array.isArray(item)) { item.forEach(visit); return; }
      if (!item || typeof item !== 'object') return;
      for (const key of ['@graph', 'mainEntity', 'itemListElement', 'item', 'video']) if (item[key]) visit(item[key]);
      if (![item['@type']].flat().some(type => type === 'VideoObject' || type === 'SocialMediaPosting')) return;
      const raw = item.url || item.mainEntityOfPage?.['@id'] || item['@id'];
      if (typeof raw !== 'string') return;
      let url;
      try { url = new URL(raw, target); } catch { return; }
      const address = /^\/@([\w.]+)\/(video|photo)\/(\d{8,25})\/?$/.exec(url.pathname);
      if (url.origin !== target.origin || !address || address[1].toLowerCase() !== handle) return;
      const counter = [item.interactionStatistic].flat().find(stat => {
        const action = stat?.interactionType?.['@type'] ?? stat?.interactionType?.['@id'] ?? stat?.interactionType;
        return typeof action === 'string' && /^(?:https?:\/\/schema\.org\/)?WatchAction$/.test(action);
      });
      const rawCount = counter?.userInteractionCount;
      const n = typeof rawCount === 'number' || (typeof rawCount === 'string' && /^\d+$/.test(rawCount)) ? Number(rawCount) : NaN;
      if (!Number.isSafeInteger(n) || n < 0 || n >= 1e15) return;
      const id = address[3];
      exactViews.set(id, n);
      const previous = posts.get(id);
      posts.set(id, { id, url: url.origin + url.pathname, title: previous?.title || (typeof item.name === 'string' ? item.name.slice(0, 200) : null),
        cover: previous?.cover || (typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : null), views: n });
    }
    for (const element of document.querySelectorAll('script[type="application/ld+json"]')) {
      const source = element.textContent;
      if (!source || source.length > 2_000_000 || seenMarkup.get(element) === source) continue;
      seenMarkup.set(element, source);
      try { visit(JSON.parse(source)); } catch { /* The public DOM is still readable when a site's markup is malformed. */ }
    }
  }
  function scan() {
    const main = document.querySelector('main, [role="main"]');
    const grid = platform === 'tiktok' ? document.querySelector('[data-e2e="user-post-item-list"]') ||
      document.querySelector('[data-e2e="user-post-item"]')?.parentElement || main || document.body : main;
    if (!grid) return null;
    for (const a of grid.querySelectorAll('a[href]')) {
      if (a.closest('header,nav,footer,aside,[role="dialog"]')) continue;
      const url = new URL(a.href);
      if (url.origin !== target.origin) continue;
      const match = platform === 'tiktok' ? /^\/@([\w.]+)\/(video|photo)\/(\d{8,25})\/?$/.exec(url.pathname) :
        /^\/(?:(\w[\w.]{0,29})\/)?(p|reels?|tv)\/([\w-]{5,40})\/?$/.exec(url.pathname);
      if (!match || (match[1] && match[1].toLowerCase() !== handle)) continue;
      const tile = a.closest('[data-e2e="user-post-item"]') || a;
      const img = tile.querySelector('img');
      const clip = tile.querySelector('video');
      const background = tile.querySelector('[style*="background-image"]')?.style.backgroundImage;
      const artwork = /^url\(["']?(.*?)["']?\)$/.exec(background || '')?.[1];
      if (platform !== 'tiktok' && !img && !clip && !artwork) continue;
      const id = match[3];
      const previous = posts.get(id);
      const viewLabel = tile.querySelector('[aria-label*=" views" i], [aria-label*=" plays" i]')?.getAttribute('aria-label');
      const icon = tile.querySelector('svg[aria-label="View Count Icon" i]');
      const views = viewCount(tile.querySelector('[data-e2e="video-views"]')?.textContent) ?? viewCount(viewLabel)
        ?? viewCount(icon?.parentElement?.nextElementSibling?.textContent);
      posts.set(id, {
        id, url: url.origin + url.pathname, title: (img?.alt || a.getAttribute('aria-label') || '').trim().slice(0, 200) || previous?.title || null,
        cover: img?.currentSrc || img?.src || clip?.poster || artwork || previous?.cover || null,
        views: exactViews.get(id) ?? views ?? previous?.views ?? null,
      });
    }
    return grid;
  }
  let audience = null;
  function snapshot() {
    const list = [...posts.values()];
    // Instagram's Reels tab puts pinned posts first. Map preserves the first appearance of a tile across scrolls.
    const selected = (platform === 'instagram' ? list : list.sort((a, b) => order(a.id) > order(b.id) ? -1 : 1)).slice(0, 30);
    return { platform, handle, audience, posts: selected, ...(accountId ? { accountId } : {}), ...(totalPosts !== null ? { totalPosts } : {}),
      ...(platform === 'tiktok' ? { verificationRequired, exactPostViews: Object.fromEntries(exactViews) } : {}), ...(platform === 'instagram' ? { gridOrder: selected.map(post => post.id) } : {}), postViews: Object.fromEntries([...posts]
      .filter(([, post]) => post.views !== null).map(([id, post]) => [id, post.views])) };
  }
  let nextReport = 0;
  let lastGrowth = Date.now();
  let quietAtBottom = 0;
  let lastCount = 0;
  const started = Date.now();
  let verificationWait = 0;
  const latest = platform === 'tiktok' && [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Latest');
  if (latest && latest.getAttribute('aria-pressed') === 'false') latest.click();
  const scanWindow = platform === 'instagram' && report ? 420_000 : 52_000;
  while (Date.now() - started - verificationWait < scanWindow && sameProfile()) {
    audience ||= followers();
    if (platform === 'tiktok') {
      if (totalPosts === null) {
        try {
          const state = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__');
          const info = state && JSON.parse(state.textContent).__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo;
          if (info?.user?.uniqueId?.toLowerCase() === handle && info.user.privateAccount === true) {
            return { platform, handle, posts: [], postViews: {}, profileRestricted: true };
          }
          if (info?.user?.uniqueId?.toLowerCase() === handle && !info.user.privateAccount) {
            if (typeof info.user.id === 'string' && /^\d{1,25}$/.test(info.user.id)) accountId = info.user.id;
            const n = Number(info.statsV2?.videoCount ?? info.stats?.videoCount ?? NaN);
            if (Number.isSafeInteger(n) && n >= 0) totalPosts = n;
          }
        } catch { /* A public profile can render without inline account statistics. */ }
      }
      if (document.querySelector('iframe[src*="/captcha/"]') || /drag the slider to fit the puzzle|verify to continue/i.test(document.body?.innerText || '')) {
        verificationRequired = true;
        // A server job stops here. In the visible extension tab only the person can complete verification.
        if (!interactive || report || verificationWait >= 120_000) break;
        const waiting = Date.now();
        await new Promise(resolve => setTimeout(resolve, 500));
        verificationWait += Date.now() - waiting;
        lastGrowth = Date.now();
        continue;
      }
      verificationRequired = false;
      readPublicVideoMarkup();
    }
    if (platform === 'instagram' && !posts.size) {
      const panel = document.querySelector('main, [role="main"]');
      const notice = (panel?.innerText ?? panel?.textContent ?? '').replace(/\s+/g, ' ');
      const gate = /Restricted profile\s*You must be (\d{1,2}) years old or (?:over|older) to see this profile/i.exec(notice);
      if (gate) return { platform, handle, audience, posts: [], minimumAge: Number(gate[1]) };
    }
    const grid = scan();
    if (platform === 'instagram' && posts.size) {
      const dialog = document.querySelector('[role="dialog"]');
      if (dialog && /sign up|log in/i.test(dialog.textContent || '')) {
        const close = dialog.querySelector('[aria-label="Close" i]')?.closest('button,[role="button"]');
        close?.click();
      }
    }
    if (posts.size !== lastCount) lastGrowth = Date.now();
    if (platform === 'tiktok' ? posts.size > 0 && posts.size !== lastCount : posts.size >= 36) {
      if (!report && platform === 'instagram') break;
      if (report && Date.now() >= nextReport) {
        report(snapshot());
        nextReport = Date.now() + 3_000;
      }
    }
    if (posts.size && Date.now() - lastGrowth > 18_000) break;
    // Allow for up to three old pinned tiles in front of the latest thirty.
    if (platform === 'tiktok' && posts.size >= Math.min(33, totalPosts ?? 33)) break;
    let pane = grid?.querySelector('a[href*="/video/"],a[href*="/photo/"]')?.closest('[data-e2e="user-post-item"]') || grid;
    while (pane && !(pane.scrollHeight > pane.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(pane).overflowY))) pane = pane.parentElement;
    pane ||= document.scrollingElement;
    if (pane && grid) {
      pane.scrollTop += Math.max(600, pane.clientHeight * .9);
      const bottom = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 4;
      quietAtBottom = bottom && posts.size === lastCount ? quietAtBottom + 1 : 0;
      if (quietAtBottom >= (report ? 20 : 8) && posts.size) break;
    }
    if (!posts.size && Date.now() - started - verificationWait > 15_000 && !grid?.querySelector('a[href*="/p/"],a[href*="/reel/"],a[href*="/video/"],a[href*="/photo/"]')) break;
    lastCount = posts.size;
    await new Promise(resolve => setTimeout(resolve, 550));
  }
  if (!sameProfile() && !posts.size) return { error: 'The site left the requested profile. Open it and try again.' };
  const error = verificationRequired ? 'TikTok requested verification before showing more posts.' :
    (platform === 'instagram' ? 'Instagram' : 'TikTok') + ' did not show a public post grid.';
  return { ...snapshot(), ...(posts.size ? {} : { error }) };
}
