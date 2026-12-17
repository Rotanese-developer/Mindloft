// Mindloft — media blocks (images, video, audio, PDFs, files), the viewer and the audio recorder.

import * as S from './store.js';
import { h, ic, sheet, btn, toast, menu, promptDialog, shareOrDownload, pickFiles } from './ui.js';
import { formatBytes, localDateKey } from './core/util.js';

export function kindOf(mime = '') {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  return 'file';
}

/** The view of a media block inside a note. */
export function mediaView(b, { onCaption, onRemove, compact = false } = {}) {
  const kind = kindOf(b.mime);
  const box = h('div', { class: `media-box kind-${kind}${compact ? ' compact' : ''}` });
  const stage = h('div', { class: 'media-stage' }, h('div', { class: 'media-loading' }, 'Loading…'));
  const info = h('div', { class: 'media-info' },
    ic(kind === 'image' ? 'image' : kind === 'video' ? 'video' : kind === 'audio' ? 'audio' : kind === 'pdf' ? 'pdf' : 'file', { size: 16 }),
    h('span', { class: 'media-name' }, b.name || 'file'),
    h('span', { class: 'media-size' }, b.size ? formatBytes(b.size) : ''));
  const more = h('button', { type: 'button', class: 'btn icon-btn media-more', 'aria-label': 'Media options' }, ic('more', { size: 18 }));
  info.appendChild(more);
  box.append(stage, info);
  if (b.text) box.appendChild(h('div', { class: 'media-caption' }, b.text));
  more.addEventListener('click', e => {
    e.stopPropagation();
    menu([
      kind === 'image' || kind === 'pdf' || kind === 'video' ? { label: 'Open full screen', icon: 'eye', onClick: () => openViewer(b) } : null,
      { label: 'Share or save to Files', icon: 'share', onClick: () => shareMedia(b) },
      onCaption ? { label: b.text ? 'Edit caption' : 'Add caption', icon: 'edit', onClick: async () => { const t = await promptDialog('Caption', { value: b.text || '' }); if (t != null) onCaption(t); } } : null,
      onRemove ? { label: 'Remove from note', icon: 'trash', danger: true, onClick: onRemove } : null,
    ]);
  });
  load();
  async function load() {
    const url = b.mediaId ? await S.mediaURL(b.mediaId) : null;
    if (!url) {
      stage.replaceChildren(h('div', { class: 'media-missing' }, ic('cloud'), h('span', {}, 'This file is not on this device yet. It will appear after sync.'),
        h('button', { type: 'button', class: 'btn small ghost', onclick: e => { e.stopPropagation(); load(); } }, 'Try again')));
      return;
    }
    let el;
    if (kind === 'image') {
      el = h('img', { src: url, alt: b.text || b.name || 'Image', loading: 'lazy', decoding: 'async' });
      el.addEventListener('click', e => { e.stopPropagation(); openViewer(b); });
    } else if (kind === 'video') {
      el = h('video', { src: url, controls: true, playsinline: true, preload: 'metadata' });
    } else if (kind === 'audio') {
      el = h('audio', { src: url, controls: true, preload: 'metadata' });
    } else {
      el = h('button', { type: 'button', class: 'file-chip' }, ic(kind === 'pdf' ? 'pdf' : 'file', { size: 28 }), h('span', {}, kind === 'pdf' ? 'Open PDF' : 'Open file'));
      el.addEventListener('click', e => { e.stopPropagation(); kind === 'pdf' ? openViewer(b) : shareMedia(b); });
    }
    stage.replaceChildren(el);
  }
  return box;
}

export async function shareMedia(b) {
  const blob = await S.mediaBlob(b.mediaId);
  if (!blob) { toast('File not available on this device yet.'); return; }
  await shareOrDownload(new Blob([blob], { type: b.mime || blob.type }), b.name || 'file');
}

export async function openViewer(b) {
  const url = await S.mediaURL(b.mediaId);
  if (!url) { toast('File not available on this device yet.'); return; }
  const kind = kindOf(b.mime);
  let content;
  if (kind === 'image') content = h('img', { src: url, alt: b.name || 'Image', class: 'viewer-img' });
  else if (kind === 'video') content = h('video', { src: url, controls: true, playsinline: true, autoplay: true, class: 'viewer-video' });
  else if (kind === 'pdf') content = h('iframe', { src: url, title: b.name || 'PDF', class: 'viewer-pdf' });
  else content = h('p', {}, b.name);
  sheet({ title: b.name || 'Viewer', full: true, cls: 'viewer', content: h('div', { class: 'viewer-stage' }, content), actions: [btn('Share / Save to Files', { icon: 'share', cls: 'ghost', onClick: () => shareMedia(b) })] });
}

export function captureFiles() {
  return pickFiles({ accept: 'image/*,video/*', capture: 'environment' });
}

// ---------- audio recorder ----------
const MIME_CANDIDATES = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/aac', 'audio/wav'];
function pickMime() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  return MIME_CANDIDATES.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || '';
}
function extFor(mime) {
  if (/mp4|aac|m4a/.test(mime)) return 'm4a';
  if (/webm/.test(mime)) return 'webm';
  if (/ogg/.test(mime)) return 'ogg';
  if (/wav/.test(mime)) return 'wav';
  return 'audio';
}

/** Record audio with the microphone. Resolves { blob, mime, name, duration } or null. */
export function recordAudio() {
  return new Promise(async resolve => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('Recording is not supported in this browser.', { kind: 'error' });
      resolve(null);
      return;
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      toast(e && e.name === 'NotAllowedError' ? 'Microphone access was denied. Allow it in Settings → Safari (or for this app) and try again.' : 'Could not open the microphone: ' + (e?.message || e), { kind: 'error', duration: 6000 });
      resolve(null);
      return;
    }
    const mime = pickMime();
    let rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
    catch { rec = new MediaRecorder(stream); }
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    let started = Date.now(), pausedFor = 0, pausedAt = 0, done = false, save = false;
    const time = h('div', { class: 'rec-time', 'aria-live': 'off' }, '0:00');
    const meter = h('div', { class: 'rec-meter' }, h('div', { class: 'rec-level' }));
    const status = h('div', { class: 'rec-status' }, h('span', { class: 'rec-dot' }), 'Recording');
    const pauseBtn = btn('Pause', { icon: 'pause', cls: 'ghost' });
    const stopBtn = btn('Stop & save', { icon: 'stop', cls: 'primary' });
    const s = sheet({ title: 'Record audio', cls: 'sheet-small recorder', content: h('div', { class: 'rec-box' }, status, time, meter), actions: [btn('Cancel', { cls: 'ghost', onClick: () => finish(false) }), pauseBtn, stopBtn], onClose: () => finish(save) });
    const elapsed = () => (pausedAt ? pausedAt : Date.now()) - started - pausedFor;
    const tick = setInterval(() => { const sec = Math.floor(elapsed() / 1000); time.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }, 250);
    let actx, raf;
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const an = actx.createAnalyser();
      an.fftSize = 512;
      actx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const lvl = meter.firstChild;
      const loop = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); lvl.style.width = Math.min(100, (m / 128) * 160) + '%'; raf = requestAnimationFrame(loop); };
      loop();
    } catch { /* meter is optional */ }
    pauseBtn.addEventListener('click', () => {
      if (rec.state === 'recording') { rec.pause(); pausedAt = Date.now(); pauseBtn.querySelector('.btn-label').textContent = 'Resume'; status.lastChild.textContent = 'Paused'; status.classList.add('paused'); }
      else if (rec.state === 'paused') { rec.resume(); pausedFor += Date.now() - pausedAt; pausedAt = 0; pauseBtn.querySelector('.btn-label').textContent = 'Pause'; status.lastChild.textContent = 'Recording'; status.classList.remove('paused'); }
    });
    stopBtn.addEventListener('click', () => { save = true; s.close(); });
    rec.start(1000);
    started = Date.now();
    function finish(keep) {
      if (done) return;
      done = true;
      clearInterval(tick);
      cancelAnimationFrame(raf);
      try { actx?.close(); } catch {}
      const duration = Math.round(elapsed() / 1000);
      const stopTracks = () => stream.getTracks().forEach(t => t.stop());
      if (!s.closed) s.close();
      if (rec.state === 'inactive') { stopTracks(); resolve(null); return; }
      rec.onstop = () => {
        stopTracks();
        if (!keep || !chunks.length) { resolve(null); return; }
        const type = rec.mimeType || mime || 'audio/mp4';
        const blob = new Blob(chunks, { type });
        const d = new Date();
        const name = `Recording ${localDateKey(d)} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}.${extFor(type)}`;
        resolve({ blob, mime: type.split(';')[0], name, duration });
      };
      try { rec.stop(); } catch { stopTracks(); resolve(null); }
    }
  });
}
