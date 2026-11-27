import { compressImage } from '../../frontend/compression/client.js';
import { zipBlob, saveFile } from '../../frontend/src/surfaces/creator-invite/zip.ts';

const $ = (id) => document.getElementById(id);
const workerUrl = URL.createObjectURL(new Blob([$('codec').textContent], { type: 'text/javascript' }));
const initial = {
  preset: 'strict',
  effort: 6,
  quality: 85,
  alphaQuality: 100,
  sharpYuv: false,
  maxEdge: 0,
  limits: [0.992, 0.964, 43, 12],
};
const labels = Object.fromEntries([...$('preset').options].map((o) => [o.value, o.textContent]));
let defaults = { ...initial },
  editing = null,
  comparing = null,
  busy = false,
  stop = false;
const items = [];
const size = (n) =>
  n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
const settingsFor = (item) => item.settings || defaults;
const selected = (item) => item.versions[item.selected];
const describe = (s) =>
  (s.preset === 'manual' ? 'Quality ' + s.quality : labels[s.preset]) +
  ' · effort ' +
  s.effort +
  ' · ' +
  (s.maxEdge ? s.maxEdge + ' px' : 'original size');
const outputName = (name) =>
  (name.replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|]/g, '-') || 'image') + '.webp';
function element(tag, cl, text) {
  const el = document.createElement(tag);
  if (cl) el.className = cl;
  if (text) el.textContent = text;
  return el;
}
function button(text, fn, disabled = false) {
  const b = element('button', '', text);
  b.onclick = fn;
  b.disabled = disabled;
  return b;
}
function announce(message) {
  $('status').textContent = message;
}

function render() {
  $('count').textContent = items.length ? 'Images (' + items.length + ')' : 'Images';
  $('defaults').textContent = describe(defaults);
  $('run').disabled = busy || !items.length;
  $('stop').hidden = !busy;
  $('batchSettings').disabled = busy;
  const outputs = items.filter(selected);
  $('zip').disabled = busy || !outputs.length;
  $('batchTotal').hidden = busy || !(outputs.length || items.some((item) => item.error));
  if (!$('batchTotal').hidden) {
    const webpBytes = outputs.reduce((sum, item) => sum + selected(item).blob.size, 0);
    const originalBytes = outputs.reduce((sum, item) => sum + item.file.size, 0);
    $('outputSize').textContent = size(webpBytes);
    $('outputSize').title = webpBytes.toLocaleString() + ' bytes';
    $('sizeDetail').textContent =
      ' · ' + outputs.length + (outputs.length === 1 ? ' image' : ' images') +
      (outputs.length ? ' · ' + size(originalBytes) + ' before compression' : '');
  }
  $('rows').replaceChildren(
    ...items.map((item) => {
      const row = element('article', 'row'),
        info = element('div'),
        actions = element('div', 'actions');
      const thumbnail = element('img', 'thumb');
      thumbnail.alt = '';
      thumbnail.src = item.originalUrl;
      const version = selected(item);
      info.append(element('div', 'name', item.file.name));
      let detail = size(item.file.size);
      if (version) {
        const difference = (version.blob.size / item.file.size - 1) * 100;
        detail +=
          ' → ' +
          size(version.blob.size) +
          ' · ' +
          (difference === 0
            ? 'same size'
            : Math.abs(difference).toFixed(1) + '% ' + (difference < 0 ? 'smaller' : 'larger'));
        detail += ' · ' + version.width + ' × ' + version.height;
        if (version.frames > 1) detail += ' · ' + version.frames + ' frames';
      }
      info.append(
        element('div', 'detail', detail),
        element(
          'div',
          item.error ? 'detail error' : 'detail',
          item.error || item.state || describe(settingsFor(item)),
        ),
      );
      if (item.versions.length) {
        const revisions = element('select', 'revision');
        revisions.setAttribute('aria-label', 'Version for ' + item.file.name);
        for (const [i, v] of item.versions.entries())
          revisions.add(
            new Option('Version ' + (i + 1) + ' · ' + describe(v.settings) + ' · ' + size(v.blob.size), i),
          );
        revisions.value = item.selected;
        revisions.onchange = () => {
          item.selected = Number(revisions.value);
          render();
        };
        info.append(revisions);
      }
      actions.append(
        button('Settings', () => openSettings(item), busy),
        button(version ? 'Rerun' : 'Run', () => run([item]), busy),
      );
      if (version)
        actions.append(
          button('Compare', () => compare(item)),
          button('Download', () => saveFile(outputName(item.file.name), version.blob)),
        );
      actions.append(
        button(
          'Remove',
          () => {
            URL.revokeObjectURL(item.originalUrl);
            for (const v of item.versions) URL.revokeObjectURL(v.url);
            items.splice(items.indexOf(item), 1);
            render();
            announce('');
          },
          busy,
        ),
      );
      row.append(thumbnail, info, actions);
      return row;
    }),
  );
}
function add(files) {
  let added = 0;
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    items.push({ file, originalUrl: URL.createObjectURL(file), versions: [], selected: -1 });
    added++;
  }
  render();
  announce(
    added ? 'Added ' + added + ' image' + (added === 1 ? '' : 's') + '.' : 'Choose image files to add.',
  );
}
$('choose').onclick = () => $('picker').click();
$('picker').onchange = (e) => {
  add(e.target.files);
  e.target.value = '';
};
for (const name of ['dragover', 'drop'])
  document.addEventListener(name, (e) => {
    e.preventDefault();
    $('drop').classList.toggle('over', name === 'dragover');
    if (name === 'drop') add(e.dataTransfer.files);
  });
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('drop').classList.remove('over');
});
document.addEventListener('paste', (e) => {
  if (e.clipboardData?.files.length) {
    e.preventDefault();
    add(e.clipboardData.files);
  }
});

function mode() {
  for (const id of ['manual', 'custom']) {
    $(id).hidden = $('preset').value !== id;
    for (const input of $(id).querySelectorAll('input')) input.disabled = $(id).hidden;
  }
}
function openSettings(item) {
  editing = item;
  const s = item ? settingsFor(item) : defaults;
  $('settingsTitle').textContent = item ? item.file.name : 'Batch settings';
  for (const [id, value] of Object.entries({
    preset: s.preset,
    effort: s.effort,
    quality: s.quality,
    alpha: s.alphaQuality,
    edge: s.maxEdge || '',
    mean: s.limits[0],
    tail: s.limits[1],
    psnr: s.limits[2],
    rms: s.limits[3],
  }))
    $(id).value = value;
  $('sharp').checked = s.sharpYuv;
  $('inherit').hidden = !item?.settings;
  $('settingsNote').textContent = item
    ? 'Rerun this image to create a new version from the original.'
    : 'Applies to images using batch settings. Individual overrides are kept.';
  mode();
  $('settingsDialog').showModal();
}
$('preset').onchange = mode;
$('batchSettings').onclick = () => openSettings(null);
$('settingsForm').onsubmit = (e) => {
  e.preventDefault();
  const num = (id) => Number($(id).value);
  const s = {
    preset: $('preset').value,
    effort: num('effort'),
    quality: num('quality'),
    alphaQuality: num('alpha'),
    sharpYuv: $('sharp').checked,
    maxEdge: num('edge'),
    limits: ['mean', 'tail', 'psnr', 'rms'].map(num),
  };
  if (editing) {
    editing.settings = s;
    editing.state = '';
  } else defaults = s;
  $('settingsDialog').close();
  render();
};
$('inherit').onclick = () => {
  editing.settings = null;
  editing.state = '';
  $('settingsDialog').close();
  render();
};
document.querySelectorAll('dialog .close').forEach((b) => (b.onclick = () => b.closest('dialog').close()));

async function run(batch) {
  if (busy) return;
  busy = true;
  stop = false;
  $('stop').disabled = false;
  let complete = 0,
    errors = 0;
  for (const [i, item] of batch.entries()) {
    if (stop) break;
    item.error = '';
    item.state = 'Compressing…';
    announce('Compressing ' + (i + 1) + ' of ' + batch.length + ' · ' + item.file.name);
    render();
    const settings = structuredClone(settingsFor(item));
    try {
      const result = await compressImage(item.file, settings, workerUrl, globalThis.proovdCompressLocally);
      item.versions.push({ ...result, settings, url: URL.createObjectURL(result.blob) });
      item.selected = item.versions.length - 1;
      complete++;
    } catch (error) {
      item.error = error.message;
      errors++;
    }
    item.state = '';
  }
  busy = false;
  render();
  announce(
    (stop ? 'Stopped. ' : '') + complete + ' completed' + (errors ? ' · ' + errors + ' failed' : '') + '.',
  );
}
$('run').onclick = () => run([...items]);
$('stop').onclick = () => {
  stop = true;
  $('stop').disabled = true;
};
$('zip').onclick = async () => {
  const names = new Set(),
    entries = [];
  try {
    for (const item of items.filter(selected)) {
      const name = outputName(item.file.name),
        stem = name.slice(0, -5);
      let unique = name,
        n = 2;
      while (names.has(unique.toLowerCase())) unique = stem + ' (' + n++ + ').webp';
      names.add(unique.toLowerCase());
      entries.push({ name: unique, data: new Uint8Array(await selected(item).blob.arrayBuffer()) });
    }
    saveFile('Proovd WebP assets.zip', zipBlob(entries));
  } catch (error) {
    announce('Could not create the ZIP. ' + error.message);
  }
};
function compare(item) {
  comparing = selected(item);
  $('compareTitle').textContent = item.file.name + ' · Version ' + (item.selected + 1);
  $('original').src = item.originalUrl;
  $('result').src = comparing.url;
  $('pair').style.cssText = '';
  $('zoom').textContent = 'Actual pixels';
  $('split').value = 50;
  $('compareDialog').showModal();
}
$('split').oninput = (e) => $('pair').style.setProperty('--split', e.target.value + '%');
$('zoom').onclick = () => {
  const actual = !$('pair').style.width;
  $('pair').style.width = actual ? comparing.width + 'px' : '';
  $('pair').style.height = actual ? comparing.height + 'px' : '';
  $('zoom').textContent = actual ? 'Fit' : 'Actual pixels';
};
render();
