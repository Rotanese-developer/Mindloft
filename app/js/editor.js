// Mindloft — block editor.
// The block being edited is a plain <textarea> (reliable caret, IME and iOS
// keyboard behaviour); every other block is rendered HTML. Undo/redo, indenting,
// select-all, the 5-slot clipboard, media and charts all work on the block list.

import * as S from './store.js';
import { h, ic, menu, toast, sheet, btn, dueLabel, pickFiles, matchTitles, displayTitle, confirmDialog } from './ui.js';
import { icon } from './icons.js';
import { renderInline, renderPlain, rawOffsetAtPoint, numbering, numLabel } from './render.js';
import { newBlock, TEXT_TYPES, blocksToMarkdown, pasteToBlocks } from './core/markdown.js';
import { findInRaw, findInPlain, titleKey } from './core/text.js';
import { deepClone, uid, debounce, localDateKey, addDays, formatBytes } from './core/util.js';
import { mergeBlockLists } from './core/merge.js';
import { mediaView, recordAudio, captureFiles } from './media.js';
import { renderChart, editChart } from './charts.js';

const MAX_INDENT = 8;
const LIST_TYPES = new Set(['bullet', 'num', 'todo']);
const TURN_INTO = [
  ['p', 'Text', 'text'], ['h1', 'Heading 1', 'heading'], ['h2', 'Heading 2', 'heading'], ['h3', 'Heading 3', 'heading'],
  ['bullet', 'Bulleted list', 'bullets'], ['num', 'Numbered list', 'numbers'], ['todo', 'To-do', 'checkbox'],
  ['quote', 'Quote', 'quote'], ['code', 'Code', 'code'],
];

let activeEditor = null;
export function currentEditor() { return activeEditor; }

export function createEditor(container, obj, opts = {}) {
  const ed = new Editor(container, obj, opts);
  return ed;
}

class Editor {
  constructor(container, obj, opts) {
    this.id = 'ed-' + uid(6);
    this.objId = obj.id;
    this.spaceId = obj.spaceId;
    this.blocks = deepClone(obj.blocks && obj.blocks.length ? obj.blocks : [newBlock('p', '')]);
    this.baseBlocks = deepClone(obj.blocks || []); // what the store holds, as far as this editor knows
    this.mergeGen = 0;
    this.opts = opts;
    this.undoStack = [];
    this.redoStack = [];
    this.typing = null;
    this.selected = new Set();
    this.hl = new Map();       // blockId -> [{start,end,cls}]
    this.find = null;          // { q, hits:[{blockId,start,end}], idx }
    this.ta = null;
    this.activeId = null;
    this.ac = null;            // autocomplete state
    this.root = h('div', { class: 'editor', dataset: { obj: obj.id } });
    this.list = h('div', { class: 'blocks', role: 'list' });
    this.tail = h('div', { class: 'ed-tail', 'aria-hidden': 'true' });
    this.root.append(this.list, this.tail);
    container.appendChild(this.root);
    this.saveSoon = debounce(() => this.save(), 450);
    this.renderAll();
    this.bind();
    this.offChange = S.on('change', e => this.onStoreChange(e));
    this.offFlush = S.on('flush', () => this.flush());
  }

  // ---------- persistence ----------
  async save() {
    if (this.destroyed && !this.pendingFinal) return;
    try {
      const saved = deepClone(this.blocks), gen = this.mergeGen;
      await S.updateObject(this.objId, { blocks: saved }, { source: this.id });
      // If a change from elsewhere was merged in meanwhile, the base is already newer.
      if (this.mergeGen === gen) this.baseBlocks = saved;
      this.opts.onSaved?.();
    } catch (e) { console.error(e); toast('Could not save: ' + e.message, { kind: 'error' }); }
  }
  flush() { if (this.ta) this.syncFromTa(); this.saveSoon.flush(); }

  // The same note was saved from somewhere else (a title or property save, the Tasks
  // list, sync). Typing may not be saved yet, so never replace the blocks wholesale:
  // merge block by block against the last saved copy, and keep the block being edited
  // (and the keyboard) where it is.
  onStoreChange(e) {
    if (!e.ids.includes(this.objId) || e.source === this.id) return;
    const o = S.get(this.objId);
    if (!o || o.deleted) return;
    this.spaceId = o.spaceId;
    const remote = o.blocks || [];
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (same(remote, this.baseBlocks)) return; // only the title, tags or properties changed
    this.syncFromTa();
    const merged = mergeBlockLists(this.baseBlocks, this.blocks, remote);
    if (!merged.length) merged.push(newBlock('p', ''));
    this.baseBlocks = deepClone(remote);
    this.mergeGen++;
    if (!same(merged, remote)) this.saveSoon();
    if (!same(merged, this.blocks)) this.applyBlocks(merged);
  }

  // Show a new list of blocks, re-rendering only blocks that changed.
  applyBlocks(next) {
    const before = new Map(this.blocks.map(b => [b.id, JSON.stringify(b)]));
    let caret = null;
    if (this.ta) {
      const id = this.activeId;
      const now = next.find(b => b.id === id);
      caret = { id, s: this.ta.selectionStart, e: this.ta.selectionEnd };
      // The block being edited was changed or removed elsewhere: leave it first.
      if (!now || JSON.stringify(now) !== before.get(id)) this.deactivate();
      else caret = null;
    }
    if (this.selected.size) this.clearSelection();
    this.blocks = next;
    this.nums = numbering(next);
    const els = next.map(b => {
      const el = this.elOf(b.id);
      return el && (b.id === this.activeId || before.get(b.id) === JSON.stringify(b)) ? el : this.renderBlock(b);
    });
    const want = new Set(els);
    for (const el of [...this.list.children]) if (!want.has(el)) el.remove();
    let ref = this.list.firstElementChild;
    for (const el of els) {
      if (el === ref) { ref = ref.nextElementSibling; continue; }
      this.list.insertBefore(el, ref);
    }
    this.refreshNumbers();
    if (this.ta && document.activeElement !== this.ta) { const { selectionStart: s, selectionEnd: e } = this.ta; this.setCaret(s, e); }
    if (caret && this.block(caret.id)) {
      const len = (this.block(caret.id).text || '').length;
      this.activate(caret.id, Math.min(caret.s, len), Math.min(caret.e, len));
    }
  }

  destroy() {
    this.flush();
    this.destroyed = true;
    this.offChange?.(); this.offFlush?.();
    document.removeEventListener('keydown', this.onDocKey);
    document.removeEventListener('copy', this.onDocCopy);
    document.removeEventListener('cut', this.onDocCopy);
    if (activeEditor === this) activeEditor = null;
    kb.hide(this);
    closeAc(this);
    selBar.hide(this);
    this.root.remove();
  }

  // ---------- snapshots / undo ----------
  snapshot() {
    const f = this.ta ? { id: this.activeId, s: this.ta.selectionStart, e: this.ta.selectionEnd } : (this.lastFocus || null);
    return { blocks: deepClone(this.blocks), focus: f };
  }
  checkpoint() {
    this.endTyping();
    if (this.ta) this.syncFromTa();
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 300) this.undoStack.shift();
    this.redoStack.length = 0;
  }
  beginTyping() {
    if (!this.typing) {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > 300) this.undoStack.shift();
      this.redoStack.length = 0;
      this.typing = { id: this.activeId };
    }
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => this.endTyping(), 900);
  }
  endTyping() { clearTimeout(this.typingTimer); this.typing = null; }
  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  undo() {
    this.endTyping();
    if (this.ta) this.syncFromTa();
    const snap = this.undoStack.pop();
    if (!snap) { toast('Nothing to undo'); return; }
    this.redoStack.push(this.snapshot());
    this.restore(snap);
  }
  redo() {
    this.endTyping();
    if (this.ta) this.syncFromTa();
    const snap = this.redoStack.pop();
    if (!snap) { toast('Nothing to redo'); return; }
    this.undoStack.push(this.snapshot());
    this.restore(snap);
  }
  /** Re-render everything while keeping the on-screen keyboard open (iOS closes it if the focused field disappears). */
  holdKeyboard(fn) {
    if (!this.ta || document.activeElement !== this.ta) { fn(); return; }
    const holder = h('textarea', { class: 'kb-holder', 'aria-hidden': 'true', tabindex: '-1' });
    document.body.appendChild(holder);
    holder.focus({ preventScroll: true });
    try { fn(); } finally { setTimeout(() => holder.remove(), 0); }
  }

  restore(snap) {
    const wasEditing = !!this.ta;
    this.blocks = deepClone(snap.blocks);
    this.holdKeyboard(() => this.restoreInner(snap, wasEditing));
  }
  restoreInner(snap, wasEditing) {
    this.renderAll();
    const f = snap.focus;
    if (wasEditing && f && this.blocks.some(b => b.id === f.id)) this.activate(f.id, f.s, f.e);
    else if (wasEditing && this.blocks.length) this.activate(this.blocks[0].id, 0);
    this.saveSoon();
    kb.refresh();
  }

  // ---------- rendering ----------
  idx(id) { return this.blocks.findIndex(b => b.id === id); }
  block(id) { return this.blocks.find(b => b.id === id); }
  elOf(id) { return this.list.querySelector(`.blk[data-id="${CSS.escape(id)}"]`); }

  renderAll() {
    const nums = numbering(this.blocks);
    this.nums = nums;
    const frag = document.createDocumentFragment();
    for (const b of this.blocks) frag.appendChild(this.renderBlock(b));
    this.list.replaceChildren(frag);
    this.ta = null; this.activeId = null;
  }

  rerenderBlock(id) {
    const old = this.elOf(id);
    const b = this.block(id);
    if (!old || !b) return;
    const isActive = this.activeId === id;
    if (isActive) return; // never replace the element being edited
    old.replaceWith(this.renderBlock(b));
  }

  refreshNumbers() {
    this.nums = numbering(this.blocks);
    for (const b of this.blocks) {
      if (b.type !== 'num') continue;
      const m = this.elOf(b.id)?.querySelector('.numl');
      if (m) m.textContent = numLabel(this.nums.get(b.id) || 1, b.indent || 0);
    }
  }

  renderBlock(b) {
    const el = h('div', { class: `blk t-${b.type}${b.checked ? ' done' : ''}${this.selected.has(b.id) ? ' sel' : ''}`, dataset: { id: b.id }, role: 'listitem', style: `--ind:${b.indent || 0}` });
    const gutter = h('div', { class: 'blk-gutter' });
    if (b.type === 'bullet') gutter.appendChild(h('span', { class: `bul lvl${(b.indent || 0) % 3}` }));
    else if (b.type === 'num') gutter.appendChild(h('span', { class: 'numl' }, numLabel(this.nums?.get(b.id) || 1, b.indent || 0)));
    else if (b.type === 'todo') {
      const c = h('button', { type: 'button', class: 'chk', role: 'checkbox', 'aria-checked': b.checked ? 'true' : 'false', 'aria-label': b.checked ? 'Mark not done' : 'Mark done' });
      c.innerHTML = b.checked ? icon('check', { size: 14 }) : '';
      c.addEventListener('pointerdown', e => e.preventDefault());
      c.addEventListener('click', e => { e.stopPropagation(); this.toggleTodo(b.id); });
      gutter.appendChild(c);
    }
    const body = h('div', { class: 'blk-body' });
    if (b.type === 'divider') body.appendChild(h('hr'));
    else if (b.type === 'media') body.appendChild(mediaView(b, { onCaption: (t) => this.setBlock(b.id, { text: t }, true), onRemove: () => this.deleteBlocks([b.id]) }));
    else if (b.type === 'chart') {
      const box = h('div', { class: 'chart-block' });
      box.appendChild(renderChart(b.chart || {}));
      const eb = btn('Edit chart', { icon: 'edit', cls: 'small ghost chart-edit' });
      eb.addEventListener('click', e => { e.stopPropagation(); this.editChartBlock(b.id); });
      box.appendChild(eb);
      body.appendChild(box);
    } else {
      const tx = h('div', { class: 'blk-text' });
      tx.innerHTML = this.blockHtml(b);
      if (!b.text) tx.dataset.ph = this.placeholderFor(b);
      body.appendChild(tx);
    }
    if (b.type === 'todo' && (b.due || b.priority)) body.appendChild(this.todoMeta(b));
    if (b.captured) body.appendChild(h('div', { class: 'blk-captured' }, b.captured));
    el.append(gutter, body);
    return el;
  }

  blockHtml(b) {
    const hls = this.hl.get(b.id) || [];
    if (b.type === 'code') return renderPlain(b.text, hls);
    return renderInline(b.text, {
      highlights: hls,
      resolve: t => S.resolveLink(t, this.spaceId),
      linkIcons: S.getSetting('showLinkIcons'),
      iconFor: o => S.typeOf(o)?.icon || 'page',
      colorFor: o => S.typeOf(o)?.color || 'slate',
      tagColor: S.tagColor,
    });
  }

  placeholderFor(b) {
    if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3') return 'Heading';
    if (b.type === 'todo') return 'To-do';
    if (b.type === 'code') return 'Code';
    if (b.type === 'quote') return 'Quote';
    if (this.blocks.length === 1) return 'Start writing… type [[ to link, # to tag';
    return '';
  }

  todoMeta(b) {
    const m = h('div', { class: 'blk-meta' });
    if (b.due) {
      const overdue = !b.checked && b.due < localDateKey();
      const chip = h('button', { type: 'button', class: `due-chip${overdue ? ' overdue' : ''}${b.due === localDateKey() ? ' today' : ''}` }, ic('calendar', { size: 13 }), dueLabel(b.due));
      chip.addEventListener('pointerdown', e => e.preventDefault());
      chip.addEventListener('click', e => { e.stopPropagation(); this.editDue(b.id); });
      m.appendChild(chip);
    }
    if (b.priority) m.appendChild(h('span', { class: `prio p${b.priority}`, title: 'Priority' }, ic('flag', { size: 13 }), ['', 'Low', 'Medium', 'High'][b.priority]));
    return m;
  }

  // ---------- activation (editing a block) ----------
  activate(id, start = null, end = start) {
    const b = this.block(id);
    if (!b) return;
    if (!TEXT_TYPES.has(b.type)) { this.deactivate(); this.lastFocus = { id, s: 0, e: 0 }; return; }
    if (this.selected.size) this.clearSelection();
    if (this.activeId === id && this.ta) { this.setCaret(start ?? this.ta.value.length, end ?? start ?? this.ta.value.length); return; }
    const prev = this.ta;
    const prevId = this.activeId;
    const el = this.elOf(id);
    if (!el) return;
    const ta = h('textarea', { class: `blk-input t-${b.type}`, rows: 1, spellcheck: S.getSetting('spellcheck') ? 'true' : 'false', autocapitalize: b.type === 'code' ? 'off' : 'sentences', autocorrect: b.type === 'code' ? 'off' : 'on', 'aria-label': 'Block text', enterkeyhint: 'enter' });
    ta.value = b.text || '';
    const txt = el.querySelector('.blk-text');
    txt.replaceWith(ta);
    el.classList.add('editing');
    this.ta = ta;
    this.activeId = id;
    activeEditor = this;
    this.bindTa(ta);
    autosize(ta);
    const s = start == null ? ta.value.length : Math.max(0, Math.min(start, ta.value.length));
    const e = end == null ? s : Math.max(0, Math.min(end, ta.value.length));
    ta.focus({ preventScroll: true });
    try { ta.setSelectionRange(s, e); } catch {}
    // Remove the previous textarea only after the new one has focus (keeps the iOS keyboard up).
    if (prev && prevId !== id) this.unmountTa(prev, prevId);
    this.ensureVisible(el);
    kb.show(this);
    this.lastFocus = { id, s, e };
  }

  unmountTa(ta, id) {
    const b = this.block(id);
    const el = ta.closest('.blk');
    if (!el) return;
    if (b) el.replaceWith(this.renderBlock(b));
    else el.remove();
  }

  deactivate() {
    if (!this.ta) return;
    this.syncFromTa();
    const ta = this.ta, id = this.activeId;
    this.lastFocus = { id, s: ta.selectionStart, e: ta.selectionEnd };
    this.ta = null; this.activeId = null;
    this.endTyping();
    closeAc(this);
    this.unmountTa(ta, id);
    kb.hide(this);
    this.saveSoon();
  }

  setCaret(s, e = s) {
    if (!this.ta) return;
    this.ta.focus({ preventScroll: true });
    try { this.ta.setSelectionRange(s, e); } catch {}
  }

  ensureVisible(el) {
    requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const bottomLimit = (vv ? vv.height + vv.offsetTop : window.innerHeight) - (kb.height() + 16);
      const topLimit = 70;
      const scroller = this.opts.scroller || document.scrollingElement;
      if (r.bottom > bottomLimit) scroller.scrollBy({ top: r.bottom - bottomLimit, behavior: 'smooth' });
      else if (r.top < topLimit) scroller.scrollBy({ top: r.top - topLimit, behavior: 'smooth' });
    });
  }

  syncFromTa() {
    if (!this.ta) return;
    const b = this.block(this.activeId);
    if (b && b.text !== this.ta.value) { b.text = this.ta.value; this.saveSoon(); }
  }

  // ---------- events ----------
  bind() {
    // Tap on a rendered block -> edit at that exact spot.
    this.list.addEventListener('click', e => this.onListClick(e));
    this.tail.addEventListener('click', () => this.focusEnd());
    // Long-press -> block menu.
    let lp = null;
    this.list.addEventListener('pointerdown', e => {
      const el = e.target.closest('.blk');
      if (!el || e.target.closest('textarea, button, a, audio, video, input')) return;
      const x = e.clientX, y = e.clientY;
      lp = { el, x, y, t: setTimeout(() => { lp.fired = true; this.blockMenu(el.dataset.id); }, 520) };
    });
    const cancel = e => { if (lp && (!e || e.type !== 'pointermove' || Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8)) { clearTimeout(lp.t); if (!lp.fired) lp = null; } };
    this.list.addEventListener('pointermove', cancel);
    this.list.addEventListener('pointerup', () => { if (lp) clearTimeout(lp.t); });
    this.list.addEventListener('pointercancel', () => cancel());
    this.list.addEventListener('contextmenu', e => {
      const el = e.target.closest('.blk');
      if (!el || e.target.closest('textarea')) return;
      e.preventDefault();
      if (!lp?.fired) this.blockMenu(el.dataset.id);
    });
    this._lp = () => { const f = lp?.fired; lp = null; return f; };
    this.onDocKey = e => {
      if (!this.selected.size || this.destroyed) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === 'Escape') { e.preventDefault(); this.clearSelection(); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); this.deleteBlocks([...this.selected]); }
      else if (e.key === 'Tab') { e.preventDefault(); this.shiftIndent(this.selectedBlocks().map(b => b.id), e.shiftKey ? -1 : 1); }
      else if (mod && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); this.selectAllBlocks(); }
      else if (mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    };
    this.onDocCopy = e => {
      if (!this.selected.size || this.destroyed) return;
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      const blocks = this.selectedBlocks();
      e.preventDefault();
      e.clipboardData?.setData('text/plain', blocksToMarkdown(blocks).trim());
      e.clipboardData?.setData('application/x-mindloft-blocks', JSON.stringify(blocks));
      S.pushClipboard(blocks);
      if (e.type === 'cut') this.deleteBlocks(blocks.map(b => b.id));
      toast(`${e.type === 'cut' ? 'Cut' : 'Copied'} ${blocks.length} block${blocks.length > 1 ? 's' : ''}`);
    };
    document.addEventListener('keydown', this.onDocKey);
    document.addEventListener('copy', this.onDocCopy);
    document.addEventListener('cut', this.onDocCopy);
  }

  onListClick(e) {
    if (this._lp && this._lp()) { e.preventDefault(); return; }
    const a = e.target.closest('a');
    if (a) {
      if (a.classList.contains('wl') && a.classList.contains('missing')) { e.preventDefault(); this.createFromMissingLink(a.dataset.link); }
      return; // other links navigate normally
    }
    if (e.target.closest('button, audio, video, input, select, .media-box')) return;
    const el = e.target.closest('.blk');
    if (!el || e.target.closest('textarea')) return;
    const id = el.dataset.id;
    if (this.selected.size) { this.toggleSelect(id); return; }
    const b = this.block(id);
    if (!b) return;
    if (!TEXT_TYPES.has(b.type)) return;
    const tx = el.querySelector('.blk-text');
    let off = b.text.length;
    if (tx && tx.contains(e.target)) off = rawOffsetAtPoint(tx, e.clientX, e.clientY, b.text.length);
    this.clearHighlights(false);
    this.activate(id, off);
  }

  async createFromMissingLink(title) {
    const o = await S.createObject({ title, spaceId: this.spaceId });
    location.hash = `#/o/${encodeURIComponent(o.id)}`;
  }

  focusEnd() {
    const last = this.blocks[this.blocks.length - 1];
    if (last && TEXT_TYPES.has(last.type) && !last.text) { this.activate(last.id, 0); return; }
    this.checkpoint();
    const nb = newBlock('p', '');
    this.blocks.push(nb);
    this.list.appendChild(this.renderBlock(nb));
    this.activate(nb.id, 0);
    this.saveSoon();
  }

  focusStart() {
    const first = this.blocks[0];
    if (first && TEXT_TYPES.has(first.type)) this.activate(first.id, 0);
    else {
      this.checkpoint();
      const nb = newBlock('p', '');
      this.blocks.unshift(nb);
      this.list.prepend(this.renderBlock(nb));
      this.activate(nb.id, 0);
      this.saveSoon();
    }
  }

  bindTa(ta) {
    ta.addEventListener('beforeinput', e => {
      if (e.inputType === 'historyUndo') { e.preventDefault(); this.undo(); return; }
      if (e.inputType === 'historyRedo') { e.preventDefault(); this.redo(); return; }
      if (e.inputType.startsWith('insert') || e.inputType.startsWith('delete')) {
        if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') return; // handled in keydown
        this.beginTyping();
      }
    });
    ta.addEventListener('input', e => this.onInput(e));
    ta.addEventListener('keydown', e => this.onKey(e));
    ta.addEventListener('paste', e => this.onPaste(e));
    ta.addEventListener('copy', () => this.onCopy(false));
    ta.addEventListener('cut', () => this.onCopy(true));
    ta.addEventListener('focus', () => { activeEditor = this; kb.show(this); });
    ta.addEventListener('blur', () => {
      // Wait a tick: if focus moved to another block of ours, do nothing.
      setTimeout(() => {
        if (this.ta !== ta) return;
        if (document.activeElement === ta) return;
        if (kb.holding) return;
        this.deactivate();
      }, 120);
    });
    ta.addEventListener('select', () => updateAc(this));
    ta.addEventListener('click', () => updateAc(this));
  }

  onInput(e) {
    const ta = this.ta;
    if (!ta) return;
    const b = this.block(this.activeId);
    if (!b) return;
    // iOS may deliver a newline through input when Enter is pressed on some keyboards.
    if (b.type !== 'code' && ta.value.includes('\n') && e.inputType === 'insertLineBreak') {
      const pos = ta.selectionStart;
      ta.value = ta.value.slice(0, pos - 1) + ta.value.slice(pos);
      b.text = ta.value;
      this.split(pos - 1);
      return;
    }
    b.text = ta.value;
    autosize(ta);
    if (this.markdownShortcut(b, e)) return;
    this.saveSoon();
    updateAc(this);
    kb.refresh();
  }

  markdownShortcut(b, e) {
    if (b.type !== 'p' || !e || !(e.inputType === 'insertText' || e.inputType === 'insertReplacementText')) return false;
    const ta = this.ta;
    const v = ta.value;
    const pos = ta.selectionStart;
    if (v === '```' && pos === 3) { this.convertWithUndo(b, 'code', '', null, '```'); return true; }
    if (v === '---' && pos === 3) {
      this.endTyping();
      this.undoStack.push({ blocks: deepClone(this.blocks.map(x => x.id === b.id ? { ...x, text: '---' } : x)), focus: { id: b.id, s: 3, e: 3 } });
      this.redoStack.length = 0;
      b.type = 'divider'; b.text = '';
      const nb = newBlock('p', '');
      this.blocks.splice(this.idx(b.id) + 1, 0, nb);
      this.ta = null; this.activeId = null;
      const el = this.elOf(b.id);
      el.replaceWith(this.renderBlock(b));
      this.elOf(b.id).after(this.renderBlock(nb));
      this.activate(nb.id, 0);
      this.saveSoon();
      return true;
    }
    if (e.data !== ' ') return false;
    const pre = v.slice(0, pos);
    const rules = [[/^#\s$/, 'h1'], [/^##\s$/, 'h2'], [/^###\s$/, 'h3'], [/^[-*+]\s$/, 'bullet'], [/^\[\s?\]\s$/, 'todo'], [/^\[[xX]\]\s$/, 'todo-done'], [/^>\s$/, 'quote']];
    if (S.getSetting('autoNumberedLists')) rules.push([/^\d{1,3}[.)]\s$/, 'num']);
    for (const [re, type] of rules) {
      if (re.test(pre)) {
        const rest = v.slice(pos);
        this.convertWithUndo(b, type === 'todo-done' ? 'todo' : type, rest, type === 'todo-done' ? { checked: true } : null, pre);
        return true;
      }
    }
    return false;
  }

  convertWithUndo(b, type, text, extra = null, typedPrefix = null) {
    // The undo point is the text *before* the shortcut was turned into formatting.
    this.endTyping();
    const before = deepClone(this.blocks);
    const bi = before.findIndex(x => x.id === b.id);
    if (typedPrefix != null) before[bi].text = typedPrefix + text;
    this.undoStack.push({ blocks: before, focus: { id: b.id, s: (typedPrefix || '').length, e: (typedPrefix || '').length } });
    this.redoStack.length = 0;
    b.type = type; b.text = text;
    if (extra) Object.assign(b, extra);
    this.remount(b.id, 0);
  }

  /** Re-render the active block with a new type/look and keep editing it. */
  remount(id, caret) {
    const b = this.block(id);
    const el = this.elOf(id);
    if (!el || !b) return;
    const keepFocus = !!this.ta && this.activeId === id;
    const oldTa = this.ta;
    if (keepFocus) {
      // Swap the element but keep a textarea focused all the time.
      const fresh = this.renderBlock(b);
      const holder = h('textarea', { class: 'kb-holder', 'aria-hidden': 'true', tabindex: '-1' });
      document.body.appendChild(holder);
      holder.focus({ preventScroll: true });
      el.replaceWith(fresh);
      this.ta = null; this.activeId = null;
      this.activate(id, caret);
      holder.remove();
      void oldTa;
    } else {
      el.replaceWith(this.renderBlock(b));
    }
    if (b.type === 'num' || LIST_TYPES.has(b.type)) this.refreshNumbers();
    this.saveSoon();
    kb.refresh();
  }

  onKey(e) {
    const ta = this.ta;
    if (!ta) return;
    if (this.ac && acKey(this, e)) return;
    const mod = e.metaKey || e.ctrlKey;
    const b = this.block(this.activeId);
    if (!b) return;
    const s = ta.selectionStart, en = ta.selectionEnd;
    if (e.isComposing || e.keyCode === 229) return;
    if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
    if (mod && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); this.redo(); return; }
    if (mod && (e.key === 'a' || e.key === 'A')) {
      if (s === 0 && en === ta.value.length) { e.preventDefault(); this.selectAllBlocks(); }
      return;
    }
    if (mod && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); this.wrapSelection('**'); return; }
    if (mod && (e.key === 'i' || e.key === 'I')) { e.preventDefault(); this.wrapSelection('*'); return; }
    if (mod && e.shiftKey && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); this.wrapSelection('=='); return; }
    if (mod && e.key === 'Enter') { e.preventDefault(); this.toggleTodo(b.id, true); return; }
    if (e.key === 'Escape') { e.preventDefault(); ta.blur(); return; }
    if (e.key === 'Tab') { e.preventDefault(); e.shiftKey ? this.outdent() : this.indent(); return; }
    if (e.key === 'Enter') {
      if (e.shiftKey || b.type === 'code') {
        if (b.type === 'code' && e.shiftKey) { e.preventDefault(); this.split(s, en); }
        return; // newline inside the block
      }
      e.preventDefault();
      this.split(s, en);
      return;
    }
    if (e.key === 'Backspace' && s === 0 && en === 0) { e.preventDefault(); this.backspaceAtStart(); return; }
    if (e.key === 'Delete' && s === ta.value.length && en === s) { e.preventDefault(); this.mergeNext(); return; }
    if (e.key === 'ArrowUp' && !e.shiftKey && !mod && s === en && !ta.value.slice(0, s).includes('\n') && caretOnFirstLine(ta)) {
      const prev = this.prevTextBlock(b.id);
      if (prev) { e.preventDefault(); this.activate(prev.id, Math.min(s, prev.text.length)); }
      return;
    }
    if (e.key === 'ArrowDown' && !e.shiftKey && !mod && s === en && !ta.value.slice(s).includes('\n') && caretOnLastLine(ta)) {
      const next = this.nextTextBlock(b.id);
      if (next) { e.preventDefault(); this.activate(next.id, Math.min(s, next.text.length)); }
      return;
    }
    if (e.key === 'ArrowLeft' && s === 0 && en === 0 && !e.shiftKey) {
      const prev = this.prevTextBlock(b.id);
      if (prev) { e.preventDefault(); this.activate(prev.id, prev.text.length); }
      return;
    }
    if (e.key === 'ArrowRight' && s === ta.value.length && en === s && !e.shiftKey) {
      const next = this.nextTextBlock(b.id);
      if (next) { e.preventDefault(); this.activate(next.id, 0); }
    }
  }

  prevTextBlock(id) { for (let i = this.idx(id) - 1; i >= 0; i--) if (TEXT_TYPES.has(this.blocks[i].type)) return this.blocks[i]; return null; }
  nextTextBlock(id) { for (let i = this.idx(id) + 1; i < this.blocks.length; i++) if (TEXT_TYPES.has(this.blocks[i].type)) return this.blocks[i]; return null; }

  // ---------- structural edits ----------
  split(s, en = s) {
    const b = this.block(this.activeId);
    if (!b) return;
    this.checkpoint();
    const text = this.ta.value;
    // Enter on an empty list item: leave the list (outdent first).
    if (!text && LIST_TYPES.has(b.type) || (!text && b.type === 'quote')) {
      if ((b.indent || 0) > 0) { this.shiftIndent([b.id], -1, false); return; }
      b.type = 'p';
      delete b.checked; delete b.due; delete b.priority;
      this.remount(b.id, 0);
      return;
    }
    const before = text.slice(0, s), after = text.slice(en);
    // Enter at the start of a non-empty heading: insert an empty paragraph above.
    if (s === 0 && en === 0 && text) {
      const nb = newBlock(LIST_TYPES.has(b.type) ? b.type : 'p', '', { indent: b.indent || 0 });
      this.blocks.splice(this.idx(b.id), 0, nb);
      this.elOf(b.id).before(this.renderBlock(nb));
      this.refreshNumbers();
      this.ensureVisible(this.elOf(b.id));
      this.saveSoon();
      return;
    }
    b.text = before;
    this.ta.value = before;
    const nextType = LIST_TYPES.has(b.type) ? b.type : (b.type === 'quote' && after ? 'quote' : 'p');
    const nb = newBlock(nextType, after, { indent: b.indent || 0 });
    if (b.type === 'todo') nb.checked = false;
    this.blocks.splice(this.idx(b.id) + 1, 0, nb);
    const curEl = this.elOf(b.id);
    curEl.after(this.renderBlock(nb));
    this.activate(nb.id, 0);
    this.refreshNumbers();
    this.saveSoon();
  }

  backspaceAtStart() {
    const b = this.block(this.activeId);
    if (!b) return;
    if (b.type !== 'p') {
      this.checkpoint();
      b.type = 'p';
      delete b.checked; delete b.due; delete b.priority; delete b.doneAt;
      this.remount(b.id, 0);
      return;
    }
    if ((b.indent || 0) > 0) { this.checkpoint(); this.shiftIndent([b.id], -1, false); return; }
    const i = this.idx(b.id);
    if (i === 0) return;
    const prev = this.blocks[i - 1];
    if (!TEXT_TYPES.has(prev.type)) {
      // Previous is media/divider/chart: remove it if this block is empty, else select it.
      this.checkpoint();
      if (!b.text) { this.removeBlockEl(b.id); this.blocks.splice(i, 1); this.saveSoon(); this.ta = null; this.activeId = null; kb.hide(this); return; }
      this.blocks.splice(i - 1, 1);
      this.elOf(prev.id)?.remove();
      this.saveSoon();
      return;
    }
    this.checkpoint();
    const joinAt = prev.text.length;
    prev.text = prev.text + this.ta.value;
    this.blocks.splice(i, 1);
    const el = this.elOf(b.id);
    this.activate(prev.id, joinAt);
    el?.remove();
    this.refreshNumbers();
    this.saveSoon();
  }

  mergeNext() {
    const b = this.block(this.activeId);
    const i = this.idx(b.id);
    const next = this.blocks[i + 1];
    if (!next) return;
    this.checkpoint();
    if (!TEXT_TYPES.has(next.type)) { this.blocks.splice(i + 1, 1); this.elOf(next.id)?.remove(); this.saveSoon(); return; }
    const caret = this.ta.value.length;
    b.text = this.ta.value + next.text;
    this.ta.value = b.text;
    autosize(this.ta);
    this.setCaret(caret);
    this.blocks.splice(i + 1, 1);
    this.elOf(next.id)?.remove();
    this.refreshNumbers();
    this.saveSoon();
  }

  removeBlockEl(id) { this.elOf(id)?.remove(); }

  /** Children = following blocks with a deeper indent. */
  subtree(id) {
    const i = this.idx(id);
    const base = this.blocks[i].indent || 0;
    const ids = [id];
    for (let j = i + 1; j < this.blocks.length && (this.blocks[j].indent || 0) > base; j++) ids.push(this.blocks[j].id);
    return ids;
  }

  indent() { this.shiftIndent(this.targetIds(), +1); }
  outdent() { this.shiftIndent(this.targetIds(), -1); }
  targetIds() { return this.selected.size ? this.blocks.filter(b => this.selected.has(b.id)).map(b => b.id) : (this.activeId ? [this.activeId] : (this.lastFocus ? [this.lastFocus.id] : [])); }

  shiftIndent(ids, dir, withCheckpoint = true) {
    if (!ids.length) return;
    // Include children of each block so the outline moves together.
    const all = new Set();
    for (const id of ids) if (this.block(id)) for (const c of this.subtree(id)) all.add(c);
    const first = this.idx(ids[0]);
    const prevIndent = first > 0 ? (this.blocks[first - 1].indent || 0) : -1;
    if (dir > 0 && (this.block(ids[0]).indent || 0) > prevIndent) { if (withCheckpoint) toast('Nothing to indent under'); return; }
    if (dir < 0 && [...all].every(id => !(this.block(id).indent > 0))) return;
    if (withCheckpoint) this.checkpoint();
    const caret = this.ta ? [this.ta.selectionStart, this.ta.selectionEnd] : null;
    const act = this.activeId;
    for (const id of all) {
      const b = this.block(id);
      b.indent = Math.max(0, Math.min(MAX_INDENT, (b.indent || 0) + dir));
    }
    for (const id of all) {
      if (id === act) {
        const el = this.elOf(id);
        el.style.setProperty('--ind', this.block(id).indent);
        el.querySelector('.bul')?.setAttribute('class', `bul lvl${this.block(id).indent % 3}`);
      }
      else this.rerenderBlock(id);
    }
    this.refreshNumbers();
    if (act && caret) this.setCaret(caret[0], caret[1]);
    this.saveSoon();
    kb.refresh();
  }

  setType(type, ids = this.targetIds()) {
    if (!ids.length) return;
    this.checkpoint();
    for (const id of ids) {
      const b = this.block(id);
      if (!b || !TEXT_TYPES.has(b.type)) continue;
      b.type = type;
      if (type !== 'todo') { delete b.checked; delete b.due; delete b.priority; delete b.doneAt; }
      else if (b.checked == null) b.checked = false;
      if (id === this.activeId) this.remount(id, this.ta?.selectionStart ?? 0);
      else this.rerenderBlock(id);
    }
    this.refreshNumbers();
    this.saveSoon();
  }

  toggleTodo(id, fromKeyboard = false) {
    const b = this.block(id);
    if (!b) return;
    this.checkpoint();
    if (b.type !== 'todo') {
      if (!TEXT_TYPES.has(b.type)) return;
      b.type = 'todo'; b.checked = false;
    } else {
      b.checked = !b.checked;
      if (b.checked) b.doneAt = Date.now(); else delete b.doneAt;
    }
    if (id === this.activeId) this.remount(id, this.ta?.selectionStart ?? b.text.length);
    else this.rerenderBlock(id);
    this.saveSoon();
    void fromKeyboard;
  }

  /** Toolbar checkbox: make the block a to-do, or turn a to-do back into text. */
  toggleTodoType() {
    const ids = this.targetIds();
    if (!ids.length) return;
    const allTodo = ids.every(id => this.block(id)?.type === 'todo');
    this.setType(allTodo ? 'p' : 'todo', ids);
  }

  toggleBullet() {
    const ids = this.targetIds();
    const all = ids.every(id => this.block(id)?.type === 'bullet');
    this.setType(all ? 'p' : 'bullet', ids);
  }

  setBlock(id, patch, withCheckpoint = false) {
    const b = this.block(id);
    if (!b) return;
    if (withCheckpoint) this.checkpoint();
    Object.assign(b, patch);
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete b[k];
    if (id !== this.activeId) this.rerenderBlock(id);
    else this.remount(id, this.ta?.selectionStart ?? 0);
    this.saveSoon();
  }

  wrapSelection(mark) {
    const ta = this.ta;
    if (!ta) return;
    this.checkpoint();
    const s = ta.selectionStart, e = ta.selectionEnd;
    const v = ta.value;
    const sel = v.slice(s, e);
    if (sel.startsWith(mark) && sel.endsWith(mark) && sel.length >= mark.length * 2) {
      ta.value = v.slice(0, s) + sel.slice(mark.length, sel.length - mark.length) + v.slice(e);
      this.setCaret(s, e - mark.length * 2);
    } else if (v.slice(s - mark.length, s) === mark && v.slice(e, e + mark.length) === mark) {
      ta.value = v.slice(0, s - mark.length) + sel + v.slice(e + mark.length);
      this.setCaret(s - mark.length, e - mark.length);
    } else {
      ta.value = v.slice(0, s) + mark + sel + mark + v.slice(e);
      this.setCaret(s + mark.length, e + mark.length);
    }
    this.block(this.activeId).text = ta.value;
    autosize(ta);
    this.saveSoon();
  }

  /** Insert text at the caret (toolbar buttons). */
  insertText(str, { select = 0 } = {}) {
    const ta = this.ta;
    if (!ta) return;
    this.beginTyping();
    const s = ta.selectionStart, e = ta.selectionEnd;
    const v = ta.value;
    const needSpace = /^[#@\[]/.test(str) && s > 0 && !/\s/.test(v[s - 1]);
    const ins = (needSpace ? ' ' : '') + str;
    ta.value = v.slice(0, s) + ins + v.slice(e);
    const c = s + ins.length - select;
    this.setCaret(c);
    this.block(this.activeId).text = ta.value;
    autosize(ta);
    this.saveSoon();
    updateAc(this);
  }

  /** Insert blocks after the active (or last focused) block. */
  insertBlocks(newBlocks, { focusLast = true } = {}) {
    if (!newBlocks.length) return;
    this.checkpoint();
    const anchorId = this.activeId || this.lastFocus?.id;
    let i = anchorId ? this.idx(anchorId) : this.blocks.length - 1;
    if (i < 0) i = this.blocks.length - 1;
    const anchor = this.blocks[i];
    // Replace an empty paragraph rather than leaving it above.
    let replaceEmpty = anchor && anchor.type === 'p' && !anchor.text && !(this.ta && this.ta.value);
    const baseIndent = anchor ? (anchor.indent || 0) : 0;
    for (const nb of newBlocks) nb.indent = Math.min(MAX_INDENT, (nb.indent || 0) + baseIndent);
    this.holdKeyboard(() => {
      if (this.ta) this.deactivateQuiet();
      if (replaceEmpty) this.blocks.splice(i, 1, ...newBlocks);
      else this.blocks.splice(i + 1, 0, ...newBlocks);
      this.renderAll();
      const last = newBlocks[newBlocks.length - 1];
      if (focusLast && TEXT_TYPES.has(last.type)) this.activate(last.id, last.text.length);
      else { kb.hide(this); this.elOf(last.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    });
    this.saveSoon();
  }

  deactivateQuiet() {
    if (!this.ta) return;
    this.syncFromTa();
    this.ta = null; this.activeId = null;
  }

  deleteBlocks(ids) {
    if (!ids.length) return;
    this.checkpoint();
    const set = new Set(ids);
    if (this.activeId && set.has(this.activeId)) this.deactivateQuiet();
    this.blocks = this.blocks.filter(b => !set.has(b.id));
    if (!this.blocks.length) this.blocks.push(newBlock('p', ''));
    this.selected.clear();
    selBar.hide(this);
    this.renderAll();
    kb.hide(this);
    this.saveSoon();
  }

  moveBlocks(ids, dir) {
    const set = new Set(ids);
    const idxs = this.blocks.map((b, i) => (set.has(b.id) ? i : -1)).filter(i => i >= 0);
    if (!idxs.length) return;
    const lo = idxs[0], hi = idxs[idxs.length - 1];
    if (dir < 0 && lo === 0) return;
    if (dir > 0 && hi === this.blocks.length - 1) return;
    this.checkpoint();
    const chunk = this.blocks.splice(lo, hi - lo + 1);
    this.blocks.splice(lo + dir, 0, ...chunk);
    const act = this.activeId, caret = this.ta ? [this.ta.selectionStart, this.ta.selectionEnd] : null;
    this.holdKeyboard(() => {
      this.renderAll();
      if (act && caret) this.activate(act, caret[0], caret[1]);
    });
    this.paintSelection();
    this.saveSoon();
  }

  duplicateBlocks(ids) {
    const copies = this.blocks.filter(b => ids.includes(b.id)).map(b => ({ ...deepClone(b), id: uid(10) }));
    const last = ids[ids.length - 1];
    this.checkpoint();
    this.blocks.splice(this.idx(last) + 1, 0, ...copies);
    this.renderAll();
    this.saveSoon();
  }

  // ---------- selection of whole blocks ----------
  selectAllBlocks() {
    if (this.ta) { this.ta.blur(); this.deactivate(); }
    this.selected = new Set(this.blocks.map(b => b.id));
    this.paintSelection();
    selBar.show(this);
  }
  toggleSelect(id) {
    if (this.selected.has(id)) this.selected.delete(id); else this.selected.add(id);
    this.paintSelection();
    if (!this.selected.size) selBar.hide(this); else selBar.show(this);
  }
  startSelect(id) {
    if (this.ta) this.deactivate();
    this.selected = new Set([id]);
    this.paintSelection();
    selBar.show(this);
  }
  clearSelection() { this.selected.clear(); this.paintSelection(); selBar.hide(this); }
  paintSelection() {
    for (const el of this.list.children) el.classList.toggle('sel', this.selected.has(el.dataset.id));
    selBar.update(this);
  }
  selectedBlocks() { return this.blocks.filter(b => this.selected.has(b.id)); }

  async copySelected(cut = false) {
    const blocks = this.selectedBlocks();
    if (!blocks.length) return;
    await copyBlocksToClipboard(blocks);
    if (cut) this.deleteBlocks(blocks.map(b => b.id));
    toast(cut ? `Cut ${blocks.length} block${blocks.length > 1 ? 's' : ''}` : `Copied ${blocks.length} block${blocks.length > 1 ? 's' : ''} · in clipboard history`);
  }

  onCopy(cut) {
    const ta = this.ta;
    if (!ta) return;
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (!sel) return;
    const b = this.block(this.activeId);
    S.pushClipboard([newBlock(b?.type && TEXT_TYPES.has(b.type) ? b.type : 'p', sel)]);
    if (cut) setTimeout(() => { this.onInput({ inputType: 'deleteByCut' }); }, 0);
  }

  onPaste(e) {
    const dt = e.clipboardData;
    if (!dt) return;
    const files = [...(dt.files || [])];
    if (files.length) { e.preventDefault(); this.addFiles(files); return; }
    const internal = dt.getData('application/x-mindloft-blocks');
    let blocks = null;
    if (internal) { try { blocks = JSON.parse(internal).map(b => ({ ...b, id: uid(10) })); } catch { blocks = null; } }
    const text = dt.getData('text/plain');
    if (!blocks && text) blocks = pasteToBlocks(text);
    if (!blocks || !blocks.length) return; // single line: let the textarea handle it
    e.preventDefault();
    this.pasteBlocks(blocks);
  }

  /** Paste several blocks at the caret: the first merges into the current block, the rest follow. */
  pasteBlocks(blocks) {
    const ta = this.ta;
    if (!ta) { this.insertBlocks(blocks.map(b => ({ ...deepClone(b), id: uid(10) }))); return; }
    this.checkpoint();
    const b = this.block(this.activeId);
    const s = ta.selectionStart, en = ta.selectionEnd;
    const before = ta.value.slice(0, s), after = ta.value.slice(en);
    const copies = blocks.map(x => ({ ...deepClone(x), id: uid(10) }));
    const first = copies[0];
    const rest = copies.slice(1);
    if (TEXT_TYPES.has(first.type) && rest.length >= 0) {
      b.text = before + first.text;
      if (!before && b.type === 'p') { b.type = first.type; if (first.checked != null) b.checked = first.checked; }
      const lastText = rest.length ? rest[rest.length - 1] : null;
      if (lastText && TEXT_TYPES.has(lastText.type)) lastText.text += after;
      else if (after) rest.push(newBlock('p', after));
      else if (!rest.length) b.text += after;
    } else {
      b.text = before;
      rest.unshift(first);
      if (after) rest.push(newBlock('p', after));
    }
    const base = b.indent || 0;
    for (const r of rest) r.indent = Math.min(MAX_INDENT, (r.indent || 0) + base);
    const i = this.idx(b.id);
    this.blocks.splice(i + 1, 0, ...rest);
    const target = rest.length ? rest[rest.length - 1] : b;
    const caret = rest.length ? Math.max(0, (target.text || '').length - after.length) : (before + first.text).length;
    this.holdKeyboard(() => {
      this.deactivateQuiet();
      this.renderAll();
      if (TEXT_TYPES.has(target.type)) this.activate(target.id, caret);
      else kb.hide(this);
    });
    this.saveSoon();
  }

  async addFiles(files) {
    const made = [];
    for (const f of files) {
      if (f.size > 500 * 1024 * 1024) { toast(`${f.name} is larger than 500 MB and was skipped.`, { kind: 'error' }); continue; }
      const stop = toast(`Saving ${f.name || 'file'} (${formatBytes(f.size)})…`, { duration: 60000 });
      try {
        const meta = await S.addMedia(f, { name: f.name || defaultName(f.type), mime: f.type, spaceId: this.spaceId });
        made.push(newBlock('media', '', { mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size }));
      } catch (e) { toast('Could not save file: ' + e.message, { kind: 'error' }); }
      stop();
    }
    if (made.length) { made.push(newBlock('p', '')); this.insertBlocks(made, { focusLast: false }); }
  }

  async recordAudioHere() {
    const r = await recordAudio();
    if (!r) return;
    const meta = await S.addMedia(r.blob, { name: r.name, mime: r.mime, spaceId: this.spaceId });
    this.insertBlocks([newBlock('media', '', { mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size, duration: r.duration }), newBlock('p', '')], { focusLast: false });
    toast('Recording saved');
  }

  async editChartBlock(id) {
    const b = this.block(id);
    const res = await editChart(b?.chart);
    if (!res) return;
    if (res === 'delete') { this.deleteBlocks([id]); return; }
    this.setBlock(id, { chart: res }, true);
  }

  async insertChart() {
    const res = await editChart(null);
    if (!res || res === 'delete') return;
    this.insertBlocks([newBlock('chart', '', { chart: res }), newBlock('p', '')], { focusLast: false });
  }

  async editDue(id) {
    const b = this.block(id);
    if (!b) return;
    const res = await dueSheet(b);
    if (!res) return;
    this.setBlock(id, res, true);
  }

  async linkPicker(trigger = '') {
    const anchor = this.ta ? { id: this.activeId, s: this.ta.selectionStart, e: this.ta.selectionEnd } : null;
    kb.holding = true;
    const { pickObject } = await import('./ui.js');
    const r = await pickObject({ title: 'Link to…' });
    kb.holding = false;
    if (!r) { if (anchor) this.activate(anchor.id, anchor.s, anchor.e); return; }
    let title = r.create || r.title;
    if (r.create) { const o = await S.createObject({ title: r.create, spaceId: this.spaceId }); title = o.title; }
    if (anchor) { this.activate(anchor.id, anchor.s, anchor.e); this.insertText(`[[${title}]]`); }
    else this.insertBlocks([newBlock('p', `[[${title}]]`)]);
    void trigger;
  }

  // ---------- block menu (long-press) ----------
  blockMenu(id) {
    const b = this.block(id);
    if (!b) return;
    if (this.ta) this.deactivate();
    const ids = this.selected.has(id) ? this.selectedBlocks().map(x => x.id) : [id];
    const items = [
      { label: 'Select', icon: 'select', onClick: () => this.startSelect(id) },
      TEXT_TYPES.has(b.type) ? { label: 'Turn into…', icon: 'text', onClick: () => this.turnIntoMenu(ids) } : null,
      b.type === 'todo' ? { label: 'Due date & priority', icon: 'calendar', onClick: () => this.editDue(id) } : null,
      '-',
      { label: 'Indent', icon: 'indent', onClick: () => this.shiftIndent(ids, +1) },
      { label: 'Outdent', icon: 'outdent', onClick: () => this.shiftIndent(ids, -1) },
      { label: 'Move up', icon: 'up', onClick: () => this.moveBlocks(ids, -1) },
      { label: 'Move down', icon: 'down', onClick: () => this.moveBlocks(ids, +1) },
      '-',
      { label: 'Copy', icon: 'copy', onClick: () => { this.selected = new Set(ids); this.copySelected(false).then(() => this.clearSelection()); } },
      { label: 'Cut', icon: 'cut', onClick: () => { this.selected = new Set(ids); this.copySelected(true); } },
      { label: 'Duplicate', icon: 'copy', onClick: () => this.duplicateBlocks(ids) },
      b.type === 'chart' ? { label: 'Edit chart', icon: 'chart', onClick: () => this.editChartBlock(id) } : null,
      { label: 'Delete', icon: 'trash', danger: true, onClick: () => this.deleteBlocks(ids) },
    ];
    menu(items);
  }

  turnIntoMenu(ids = this.targetIds()) {
    const cur = this.block(ids[0])?.type;
    const anchor = this.ta ? { id: this.activeId, s: this.ta.selectionStart, e: this.ta.selectionEnd } : null;
    menu(TURN_INTO.map(([t, label, ico]) => ({ label, icon: ico, checked: t === cur, onClick: () => { this.setType(t, ids); if (anchor && !this.ta) this.activate(anchor.id, anchor.s, anchor.e); } })), { title: 'Turn into' });
  }

  insertMenu() {
    const anchor = this.ta ? { id: this.activeId, s: this.ta.selectionStart, e: this.ta.selectionEnd } : this.lastFocus;
    if (this.ta) this.deactivate();
    const back = () => { if (anchor && this.block(anchor.id)) this.lastFocus = anchor; };
    back();
    const addBlock = (type, extra) => () => {
      back();
      const anchorB = anchor && this.block(anchor.id);
      if (anchorB && anchorB.type === 'p' && !anchorB.text && TEXT_TYPES.has(type)) { this.setType(type, [anchorB.id]); this.activate(anchorB.id, 0); return; }
      this.insertBlocks([newBlock(type, '', extra || {})]);
    };
    menu([
      { label: 'Link to a note', icon: 'link', hint: '[[ or @ while typing', onClick: () => { back(); this.linkPicker(); } },
      { label: 'Photo or video from library', icon: 'image', onClick: async () => { back(); const f = await pickFiles({ accept: 'image/*,video/*', multiple: true }); this.addFiles(f); } },
      { label: 'Take photo or video', icon: 'camera', onClick: async () => { back(); const f = await captureFiles(); this.addFiles(f); } },
      { label: 'Record audio', icon: 'mic', onClick: () => { back(); this.recordAudioHere(); } },
      { label: 'Audio, PDF or any file', icon: 'attach', onClick: async () => { back(); const f = await pickFiles({ multiple: true }); this.addFiles(f); } },
      { label: 'Chart', icon: 'chart', onClick: () => { back(); this.insertChart(); } },
      '-',
      { label: 'To-do', icon: 'checkbox', onClick: addBlock('todo', { checked: false }) },
      { label: 'Heading 1', icon: 'heading', onClick: addBlock('h1') },
      { label: 'Heading 2', icon: 'heading', onClick: addBlock('h2') },
      { label: 'Heading 3', icon: 'heading', onClick: addBlock('h3') },
      { label: 'Bulleted list', icon: 'bullets', onClick: addBlock('bullet') },
      { label: 'Numbered list', icon: 'numbers', onClick: addBlock('num') },
      { label: 'Quote', icon: 'quote', onClick: addBlock('quote') },
      { label: 'Code', icon: 'code', onClick: addBlock('code') },
      { label: 'Divider', icon: 'divider', onClick: () => { back(); this.insertBlocks([newBlock('divider', ''), newBlock('p', '')]); } },
      { label: "Today's date link", icon: 'calendarDay', onClick: () => { back(); const anchorB = anchor && this.block(anchor.id); if (anchorB && TEXT_TYPES.has(anchorB.type)) { this.activate(anchor.id, anchor.s, anchor.e); this.insertText(`[[${dailyTitleFor(localDateKey())}]]`); } } },
    ], { title: 'Insert' });
  }

  // ---------- highlights, find, jump ----------
  clearHighlights(rerender = true) {
    if (!this.hl.size) return;
    const ids = [...this.hl.keys()];
    this.hl.clear();
    if (rerender) for (const id of ids) this.rerenderBlock(id);
  }

  /** Scroll to and flash an exact range (raw offsets) in a block. */
  jumpTo({ blockId, start, end }) {
    const b = this.block(blockId);
    if (!b) return false;
    if (this.ta) this.deactivate();
    this.clearHighlights();
    if (TEXT_TYPES.has(b.type) && end > start) this.hl.set(blockId, [{ start, end, cls: 'hit cur flash' }]);
    this.rerenderBlock(blockId);
    const el = this.elOf(blockId);
    if (!el) return false;
    el.classList.add('jump');
    const target = el.querySelector('.hit') || el;
    requestAnimationFrame(() => {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
      setTimeout(() => el.classList.remove('jump'), 2400);
    });
    this.lastFocus = { id: blockId, s: start, e: end };
    return true;
  }

  /** Find in this note. Returns number of hits. */
  setFind(q) {
    if (this.ta) this.deactivate();
    this.hl.clear();
    const hits = [];
    if (q && q.trim()) {
      for (const b of this.blocks) {
        if (typeof b.text !== 'string' || !b.text) continue;
        const ms = b.type === 'code' ? findInPlain(b.text, q) : findInRaw(b.text, q);
        for (const m of ms) hits.push({ blockId: b.id, start: m.start, end: m.end });
      }
    }
    this.find = { q, hits, idx: hits.length ? 0 : -1 };
    this.paintFind();
    return hits.length;
  }
  findStep(dir) {
    if (!this.find || !this.find.hits.length) return;
    const n = this.find.hits.length;
    this.find.idx = (this.find.idx + dir + n) % n;
    this.paintFind();
  }
  paintFind() {
    const touched = new Set([...this.hl.keys()]);
    this.hl.clear();
    const f = this.find;
    if (f) f.hits.forEach((x, i) => {
      if (!this.hl.has(x.blockId)) this.hl.set(x.blockId, []);
      this.hl.get(x.blockId).push({ start: x.start, end: x.end, cls: i === f.idx ? 'hit cur' : 'hit' });
      touched.add(x.blockId);
    });
    for (const id of touched) this.rerenderBlock(id);
    const cur = f && f.hits[f.idx];
    if (cur) this.list.querySelector(`.blk[data-id="${CSS.escape(cur.blockId)}"] .hit.cur`)?.scrollIntoView({ block: 'center' });
  }
  endFind() { this.find = null; this.clearHighlights(); }

  getBlocks() { if (this.ta) this.syncFromTa(); return this.blocks; }
}

// ---------- helpers ----------
function autosize(ta) {
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
}

function caretOnFirstLine(ta) {
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 24;
  return ta.scrollHeight < lh * 1.6 || caretY(ta) < lh * 0.9;
}
function caretOnLastLine(ta) {
  const lh = parseFloat(getComputedStyle(ta).lineHeight) || 24;
  return ta.scrollHeight < lh * 1.6 || caretY(ta) > ta.scrollHeight - lh * 1.1;
}
/** Approximate the caret's y offset inside a textarea using a mirror element. */
function caretY(ta) {
  const m = document.createElement('div');
  const cs = getComputedStyle(ta);
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'padding', 'border', 'boxSizing', 'whiteSpace', 'wordWrap', 'overflowWrap']) m.style[p] = cs[p];
  m.style.position = 'absolute'; m.style.visibility = 'hidden'; m.style.width = ta.clientWidth + 'px'; m.style.whiteSpace = 'pre-wrap';
  m.textContent = ta.value.slice(0, ta.selectionStart);
  const mark = document.createElement('span'); mark.textContent = '​';
  m.appendChild(mark);
  document.body.appendChild(m);
  const y = mark.offsetTop;
  m.remove();
  return y;
}

function defaultName(mime) {
  const ext = (mime || '').split('/')[1]?.split(';')[0] || 'bin';
  const d = new Date();
  return `File ${localDateKey(d)} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}.${ext}`;
}

function dailyTitleFor(key) {
  const o = S.findDaily(key);
  if (o) return o.title;
  return key;
}

export async function copyBlocksToClipboard(blocks) {
  await S.pushClipboard(blocks);
  const md = blocksToMarkdown(blocks).trim();
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const item = new ClipboardItem({ 'text/plain': new Blob([md], { type: 'text/plain' }) });
      await navigator.clipboard.write([item]);
    } else await navigator.clipboard?.writeText(md);
  } catch { /* system clipboard can be blocked; history still has it */ }
}

/** Due date + priority sheet for a to-do. Resolves to a patch or null. */
export function dueSheet(b) {
  return new Promise(resolve => {
    let result = null;
    const today = localDateKey();
    const date = h('input', { type: 'date', class: 'input', value: b.due || '' });
    const quick = h('div', { class: 'chips' },
      [['Today', today], ['Tomorrow', addDays(today, 1)], ['Next week', addDays(today, 7)], ['No date', '']].map(([l, v]) => {
        const c = h('button', { type: 'button', class: 'chip' }, l);
        c.addEventListener('click', () => { date.value = v; });
        return c;
      }));
    let prio = b.priority || 0;
    const prioRow = h('div', { class: 'chips' }, ['None', 'Low', 'Medium', 'High'].map((l, i) => {
      const c = h('button', { type: 'button', class: `chip${i === prio ? ' on' : ''}` }, l);
      c.addEventListener('click', () => { prio = i; for (const x of prioRow.children) x.classList.remove('on'); c.classList.add('on'); });
      return c;
    }));
    const s = sheet({
      title: 'Due date & priority', cls: 'sheet-small',
      content: h('div', { class: 'stack' }, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Due date'), date), quick, h('div', { class: 'field-label' }, 'Priority'), prioRow),
      actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn('Save', { cls: 'primary', onClick: () => { result = { due: date.value || undefined, priority: prio || undefined }; s.close(); } })],
      onClose: () => resolve(result),
    });
  });
}

// ---------- autocomplete for [[links]], @mentions and #tags ----------
function acContext(ed) {
  const ta = ed.ta;
  if (!ta || ta.selectionStart !== ta.selectionEnd) return null;
  const pos = ta.selectionStart;
  const before = ta.value.slice(0, pos);
  let m = /\[\[([^\[\]\n|]{0,60})$/.exec(before);
  if (m) return { kind: 'link', from: m.index, q: m[1], closeAfter: ta.value.slice(pos, pos + 2) === ']]' };
  m = /(^|[\s(])@([^\s@\[\]][^@\[\]\n]{0,40})?$/.exec(before);
  if (m) return { kind: 'mention', from: m.index + m[1].length, q: m[2] || '' };
  m = /(^|[\s(\[{,;])#([\p{L}\p{N}_\-\/]{0,40})$/u.exec(before);
  if (m) return { kind: 'tag', from: m.index + m[1].length, q: m[2] };
  return null;
}

let acEl = null;
function updateAc(ed) {
  const ctx = acContext(ed);
  if (!ctx) { closeAc(ed); return; }
  let items = [];
  if (ctx.kind === 'tag') {
    const q = ctx.q.toLowerCase();
    items = S.allTags().filter(t => t.name.toLowerCase().startsWith(q) && t.name.toLowerCase() !== q).slice(0, 8).map(t => ({ label: '#' + t.name, sub: `${t.count} note${t.count === 1 ? '' : 's'}`, value: t.name }));
    if (!items.length) { closeAc(ed); return; }
  } else {
    const found = matchTitles(ctx.q.trim(), { limit: 8 }).filter(o => o.id !== ed.objId);
    items = found.map(o => ({ label: displayTitle(o), sub: S.typeOf(o)?.name || '', obj: o }));
    if (ctx.q.trim() && !found.some(o => titleKey(o.title) === titleKey(ctx.q))) items.push({ label: `Create “${ctx.q.trim()}”`, create: ctx.q.trim() });
    if (ctx.kind === 'mention' && !ctx.q) items = items.slice(0, 6);
    if (!items.length) { closeAc(ed); return; }
  }
  ed.ac = { ...ctx, items, sel: 0 };
  renderAc(ed);
}

function renderAc(ed) {
  if (!acEl) {
    acEl = h('div', { class: 'ac-pop', role: 'listbox' });
    acEl.addEventListener('pointerdown', e => e.preventDefault());
    document.body.appendChild(acEl);
  }
  acEl.replaceChildren(...ed.ac.items.map((it, i) => {
    const row = h('button', { type: 'button', class: `ac-item${i === ed.ac.sel ? ' on' : ''}`, role: 'option' },
      it.obj ? h('span', { class: `ac-ico c-${S.typeOf(it.obj)?.color || 'slate'}`, html: icon(S.typeOf(it.obj)?.icon || 'page', { size: 16 }) }) : (it.create ? ic('plus', { size: 16 }) : ic('hash', { size: 16 })),
      h('span', { class: 'ac-label' }, it.label), it.sub ? h('small', {}, it.sub) : null);
    row.addEventListener('click', () => pickAc(ed, i));
    return row;
  }));
  acEl.hidden = false;
  positionAc(ed);
}

function positionAc() {
  if (!acEl || acEl.hidden) return;
  const vv = window.visualViewport;
  const bottom = (vv ? window.innerHeight - vv.height - vv.offsetTop : 0) + kb.height() + 6;
  acEl.style.bottom = Math.max(6, bottom) + 'px';
}

function closeAc(ed) {
  if (ed) ed.ac = null;
  if (acEl) acEl.hidden = true;
}

function acKey(ed, e) {
  const ac = ed.ac;
  if (!ac) return false;
  if (e.key === 'ArrowDown') { e.preventDefault(); ac.sel = (ac.sel + 1) % ac.items.length; renderAc(ed); return true; }
  if (e.key === 'ArrowUp') { e.preventDefault(); ac.sel = (ac.sel - 1 + ac.items.length) % ac.items.length; renderAc(ed); return true; }
  if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickAc(ed, ac.sel); return true; }
  if (e.key === 'Escape') { e.preventDefault(); closeAc(ed); return true; }
  return false;
}

async function pickAc(ed, i) {
  const ac = ed.ac;
  const ta = ed.ta;
  if (!ac || !ta) return;
  const it = ac.items[i];
  const pos = ta.selectionStart;
  let insert;
  if (ac.kind === 'tag') insert = '#' + it.value + ' ';
  else {
    let title = it.obj ? it.obj.title || displayTitle(it.obj) : it.create;
    if (it.create) { const o = await S.createObject({ title: it.create, spaceId: ed.spaceId }); title = o.title; }
    insert = `[[${title}]]`;
  }
  ed.checkpoint();
  const v = ta.value;
  const endCut = ac.kind === 'link' && ac.closeAfter ? pos + 2 : pos;
  ta.value = v.slice(0, ac.from) + insert + v.slice(endCut);
  const caret = ac.from + insert.length;
  ed.setCaret(caret);
  ed.block(ed.activeId).text = ta.value;
  autosize(ta);
  closeAc(ed);
  ed.saveSoon();
}

// ---------- keyboard toolbar (sits on top of the on-screen keyboard) ----------
const kb = {
  el: null, ed: null, holding: false, _h: 0,
  build() {
    if (this.el) return;
    const B = (name, label, fn, cls = '') => {
      const b = h('button', { type: 'button', class: `kb-btn ${cls}`, 'aria-label': label, title: label, html: icon(name, { size: 20 }) });
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => { if (this.ed) fn(this.ed); });
      return b;
    };
    this.undoBtn = B('undo', 'Undo', ed => ed.undo());
    this.redoBtn = B('redo', 'Redo', ed => ed.redo());
    const scroll = h('div', { class: 'kb-scroll' },
      B('checkbox', 'To-do', ed => ed.toggleTodoType()),
      B('outdent', 'Outdent', ed => ed.outdent()),
      B('indent', 'Indent', ed => ed.indent()),
      B('hash', 'Tag', ed => ed.insertText('#')),
      B('plus', 'Insert', ed => ed.insertMenu()),
      B('at', 'Mention / link', ed => ed.insertText('@')),
      B('bullets', 'Bulleted list', ed => ed.toggleBullet()),
      this.undoBtn, this.redoBtn,
      B('text', 'Turn into', ed => ed.turnIntoMenu()),
      B('clipboard', 'Clipboard history', ed => clipboardPanel(ed)),
      B('select', 'Select all blocks', ed => ed.selectAllBlocks()),
      B('mic', 'Record audio', ed => ed.recordAudioHere()),
      B('calendar', 'Due date', ed => { const id = ed.activeId; if (id && ed.block(id)?.type !== 'todo') ed.setType('todo', [id]); if (id) ed.editDue(id); }),
    );
    const hide = B('keyboardHide', 'Hide keyboard', ed => { ed.ta?.blur(); ed.deactivate(); }, 'kb-hide');
    this.el = h('div', { class: 'kb-bar', role: 'toolbar', 'aria-label': 'Editing tools' }, scroll, hide);
    this.el.hidden = true;
    document.body.appendChild(this.el);
    const vv = window.visualViewport;
    const place = () => this.place();
    vv?.addEventListener('resize', place);
    vv?.addEventListener('scroll', place);
    window.addEventListener('resize', place);
  },
  place() {
    if (!this.el || this.el.hidden) return;
    const vv = window.visualViewport;
    const off = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    this.el.style.transform = `translateY(${-off}px)`;
    document.documentElement.style.setProperty('--kb-off', off + 'px');
    positionAc();
  },
  show(ed) {
    this.build();
    this.ed = ed;
    this.el.hidden = false;
    document.body.classList.add('kb-open');
    this.place();
    this.refresh();
  },
  hide(ed) {
    if (!this.el || (ed && this.ed !== ed)) return;
    this.el.hidden = true;
    this.ed = null;
    document.body.classList.remove('kb-open');
    document.documentElement.style.setProperty('--kb-off', '0px');
  },
  refresh() {
    if (!this.el || !this.ed) return;
    this.undoBtn.disabled = !this.ed.canUndo() && !this.ed.typing;
    this.redoBtn.disabled = !this.ed.canRedo();
  },
  height() { return this.el && !this.el.hidden ? this.el.offsetHeight : 0; },
};

// ---------- selection bar (when whole blocks are selected) ----------
const selBar = {
  el: null, ed: null,
  build() {
    if (this.el) return;
    const B = (name, label, fn, cls = '') => {
      const b = h('button', { type: 'button', class: `sel-btn ${cls}` }, ic(name, { size: 18 }), h('span', {}, label));
      b.addEventListener('click', () => this.ed && fn(this.ed));
      return b;
    };
    this.count = h('span', { class: 'sel-count' });
    this.el = h('div', { class: 'sel-bar', role: 'toolbar', 'aria-label': 'Selected blocks' },
      h('div', { class: 'sel-top' }, this.count,
        h('button', { type: 'button', class: 'link-btn', onclick: () => this.ed && (this.ed.selected.size === this.ed.blocks.length ? this.ed.clearSelection() : this.ed.selectAllBlocks()) }, 'All / none'),
        h('button', { type: 'button', class: 'link-btn strong', onclick: () => this.ed?.clearSelection() }, 'Done')),
      h('div', { class: 'sel-actions' },
        B('copy', 'Copy', ed => ed.copySelected(false).then(() => ed.clearSelection())),
        B('cut', 'Cut', ed => ed.copySelected(true)),
        B('outdent', 'Outdent', ed => ed.shiftIndent(ed.selectedBlocks().map(b => b.id), -1)),
        B('indent', 'Indent', ed => ed.shiftIndent(ed.selectedBlocks().map(b => b.id), +1)),
        B('text', 'Turn into', ed => ed.turnIntoMenu(ed.selectedBlocks().map(b => b.id))),
        B('up', 'Up', ed => ed.moveBlocks(ed.selectedBlocks().map(b => b.id), -1)),
        B('down', 'Down', ed => ed.moveBlocks(ed.selectedBlocks().map(b => b.id), +1)),
        B('trash', 'Delete', async ed => { const n = ed.selected.size; if (n > 3 && !(await confirmDialog(`Delete ${n} blocks?`, { ok: 'Delete', danger: true }))) return; ed.deleteBlocks([...ed.selected]); toast(`Deleted ${n} block${n > 1 ? 's' : ''}`, { action: 'Undo', onAction: () => ed.undo() }); }, 'danger')));
    this.el.hidden = true;
    document.body.appendChild(this.el);
  },
  show(ed) { this.build(); this.ed = ed; this.el.hidden = false; document.body.classList.add('selecting'); this.update(ed); },
  hide(ed) { if (!this.el || (ed && this.ed !== ed)) return; this.el.hidden = true; this.ed = null; document.body.classList.remove('selecting'); },
  update(ed) { if (this.el && this.ed === ed) this.count.textContent = `${ed.selected.size} selected`; },
};

// ---------- clipboard history panel (last 5) ----------
export function clipboardPanel(ed) {
  const anchor = ed && ed.ta ? { id: ed.activeId, s: ed.ta.selectionStart, e: ed.ta.selectionEnd } : ed?.lastFocus;
  if (ed?.ta) { kb.holding = true; }
  const list = h('div', { class: 'clip-list' });
  const s = sheet({ title: `Clipboard (last ${S.CLIPBOARD_MAX})`, content: h('div', { class: 'stack' }, h('p', { class: 'hint' }, 'Copied text and blocks are kept here on this device. Tap one to paste it.'), list), onClose: () => { kb.holding = false; if (ed && anchor && !ed.ta && ed.block(anchor.id) && TEXT_TYPES.has(ed.block(anchor.id).type) && !pasted) ed.activate(anchor.id, anchor.s, anchor.e); } });
  let pasted = false;
  const render = () => {
    list.replaceChildren();
    const entries = S.clipboard();
    if (!entries.length) { list.appendChild(h('p', { class: 'empty' }, 'Nothing copied yet. Select text or blocks and copy them.')); return; }
    for (const en of entries) {
      const row = h('div', { class: 'clip-row' },
        h('button', { type: 'button', class: 'clip-main' }, h('span', { class: 'clip-preview' }, en.preview || '(empty)'), h('small', {}, `${en.blocks.length} block${en.blocks.length > 1 ? 's' : ''} · ${new Date(en.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`)),
        h('button', { type: 'button', class: 'icon-btn btn', 'aria-label': 'Remove', html: icon('close', { size: 16 }) }));
      row.firstChild.addEventListener('click', () => {
        pasted = true;
        s.close();
        if (!ed) return;
        if (anchor && ed.block(anchor.id) && TEXT_TYPES.has(ed.block(anchor.id).type)) {
          ed.activate(anchor.id, anchor.s, anchor.e);
          if (en.blocks.length === 1 && TEXT_TYPES.has(en.blocks[0].type)) ed.insertText(en.blocks[0].text);
          else ed.pasteBlocks(en.blocks);
        } else ed.insertBlocks(en.blocks.map(b => ({ ...deepClone(b), id: uid(10) })));
      });
      row.lastChild.addEventListener('click', async () => { await S.removeClipboard(en.id); render(); });
      list.appendChild(row);
    }
  };
  render();
}

export { kb as keyboardBar };
