// The admin page initiates each read. The worker opens a new tab for that profile.
if (['https://app.proovd.co', 'http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://127.0.0.1:3000'].includes(location.origin)) {
  const pending = new Set();
  const finish = (id, payload) => {
    if (!pending.delete(id)) return;
    document.dispatchEvent(new CustomEvent('proovd:profile-result', { detail: JSON.stringify({ id, ...payload }) }));
  };
  document.addEventListener('proovd:profile-ping', () => {
    if (location.pathname.startsWith('/admin')) document.dispatchEvent(new CustomEvent('proovd:profile-ready', { detail: 'background-tiktok' }));
  });
  document.addEventListener('proovd:profile-read', async event => {
    if (!location.pathname.startsWith('/admin') || pending.size) return;
    let request;
    try { request = JSON.parse(event.detail); } catch { return; }
    if (typeof request.id !== 'string' || request.id.length > 80) return;
    pending.add(request.id);
    setTimeout(() => finish(request.id, { error: 'The profile reader timed out. Try the channel again.' }),
      /^https:\/\/www\.tiktok\.com\//.test(request.url) ? 570_000 : 72_000);
    try {
      const reply = await chrome.runtime.sendMessage({ type: 'start', id: request.id, url: request.url, interactive: request.interactive === true });
      if (!reply?.ok) finish(request.id, { error: 'The profile could not be opened.' });
    } catch { finish(request.id, { error: 'Reload Proovd to reconnect the profile reader.' }); }
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message.type === 'result') finish(message.id, message);
  });
}
