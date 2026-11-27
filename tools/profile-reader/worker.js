importScripts('grid.js');

function isAdmin(url) {
  try {
    const page = new URL(url);
    return ['https://app.proovd.co', 'http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://127.0.0.1:3000'].includes(page.origin)
      && /^\/admin(?:\/|$)/.test(page.pathname);
  } catch { return false; }
}

function profileUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^www\./, '');
    const name = host === 'instagram.com' ? /^\/([\w.]{1,30})(?:\/reels)?\/?$/i.exec(url.pathname)?.[1]
      : host === 'tiktok.com' ? /^\/@([\w.]{1,32})\/?$/.exec(url.pathname)?.[1] : null;
    if (!name || (host === 'instagram.com' && /^(accounts|explore|direct|stories|reels|p|reel|about)$/i.test(name))) return null;
    return 'https://www.' + host + '/' + (host === 'tiktok.com' ? '@' : '') + name + (host === 'instagram.com' ? '/reels/' : '/');
  } catch { return null; }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const url = profileUrl(message.url);
  if (message.type !== 'start' || !url || !sender.tab?.id || !isAdmin(sender.url) || sender.frameId !== 0) return;
  (async () => {
    const instagram = new URL(url).hostname === 'www.instagram.com';
    const interactive = !instagram && message.interactive === true;
    const tab = await chrome.tabs.create({ url: 'about:blank', active: interactive, windowId: sender.tab.windowId });
    await chrome.storage.session.set({ [tab.id]: { id: message.id, source: sender.tab.id, url, interactive } });
    await chrome.tabs.update(tab.id, { url });
  })().then(() => reply({ ok: true }), () => reply({ ok: false }));
  return true;
});

async function finish(tabId, job, result) {
  await chrome.storage.session.remove(String(tabId));
  await chrome.tabs.sendMessage(job.source, { ...result, id: job.id, type: 'result' }).catch(() => {});
}

const running = new Set();
async function collectFromTab(tabId, job) {
  const tiktok = new URL(job.url).hostname === 'www.tiktok.com';
  for (let attempt = 0; ; attempt++) {
    try {
      const [answer] = await chrome.scripting.executeScript({ target: { tabId }, func: readProfileGrid, args: [job.url, null, job.interactive === true] });
      if (answer?.result) return answer.result;
    } catch (error) {
      if (!tiktok || !/frame|document|navigat|context/i.test(String(error))) throw error;
    }
    // Completing TikTok's verification can replace the document while the collector is waiting.
    if (!tiktok || attempt >= 2) break;
    await new Promise(resolve => setTimeout(resolve, 500));
    const tab = await chrome.tabs.get(tabId);
    if (profileUrl(tab.url)?.toLowerCase() !== job.url.toLowerCase()) break;
  }
  return { error: 'The profile grid could not be read.' };
}
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== 'complete' || running.has(tabId) || !tab.url || tab.url === 'about:blank') return;
  const job = (await chrome.storage.session.get(String(tabId)))[tabId];
  if (!job || running.has(tabId)) return;
  running.add(tabId);
  try {
    if (profileUrl(tab.url)?.toLowerCase() !== job.url.toLowerCase()) {
      const instagram = new URL(job.url).hostname === 'www.instagram.com';
      await finish(tabId, job, { error: instagram ? 'Instagram did not show a public post grid.' : 'TikTok did not show this public profile.' });
      if (!instagram && !job.interactive && !tab.active) await chrome.tabs.remove(tabId);
      if (instagram) {
        const current = await chrome.tabs.get(tabId);
        const page = current.url && new URL(current.url);
        if (!current.active && page && page.origin === 'https://www.instagram.com' && /^\/accounts\/login\/?$/.test(page.pathname)) await chrome.tabs.remove(tabId);
      }
      return;
    }
    const result = await collectFromTab(tabId, job);
    await finish(tabId, job, result);
    const current = await chrome.tabs.get(tabId);
    const backgroundInstagram = !current.active && new URL(job.url).hostname === 'www.instagram.com';
    const backgroundTikTok = !job.interactive && !current.active && new URL(job.url).hostname === 'www.tiktok.com';
    if ((backgroundInstagram || backgroundTikTok || result.posts?.length) && profileUrl(current.url)?.toLowerCase() === job.url.toLowerCase()) {
      if (current.active) await chrome.tabs.update(job.source, { active: true }).catch(() => {});
      await chrome.tabs.remove(tabId);
    }
  } catch {
    await finish(tabId, job, { error: 'The profile closed or stopped loading before the reader finished.' });
    const current = await chrome.tabs.get(tabId).catch(() => null);
    if (!job.interactive && current && !current.active && profileUrl(current.url)?.toLowerCase() === job.url.toLowerCase()) await chrome.tabs.remove(tabId);
  } finally { running.delete(tabId); }
});

chrome.tabs.onRemoved.addListener(async tabId => {
  const job = (await chrome.storage.session.get(String(tabId)))[tabId];
  if (job) await finish(tabId, job, { error: 'The profile tab was closed.' });
});
