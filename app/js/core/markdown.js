// Mindloft — Markdown <-> blocks, and a small YAML front-matter reader/writer.
// Used for Markdown export, Markdown/Capacities import, and pasting multi-line text.

import { uid } from './util.js';

export const BLOCK_TYPES = ['p', 'h1', 'h2', 'h3', 'bullet', 'num', 'todo', 'quote', 'code', 'divider', 'media', 'chart'];
export const TEXT_TYPES = new Set(['p', 'h1', 'h2', 'h3', 'bullet', 'num', 'todo', 'quote', 'code']);

export function newBlock(type = 'p', text = '', extra = {}) {
  return { id: uid(10), type, text, indent: 0, ...extra };
}

// ---------- front matter ----------

function parseScalar(v) {
  const s = v.trim();
  if (s === '') return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    const inner = s.slice(1, -1);
    return s[0] === '"' ? inner.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\') : inner.replace(/''/g, "'");
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(s) && s.length < 16) return Number(s);
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitFlow(inner).map(parseScalar);
  }
  return s;
}

function splitFlow(s) {
  const out = [];
  let cur = '', q = null;
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === ',') { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** Split "---\nyaml\n---\nbody". Returns { data, body }. Tolerates no front matter. */
export function parseFrontMatter(text) {
  const src = String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (!src.startsWith('---\n')) return { data: {}, body: src };
  const end = src.indexOf('\n---', 4);
  if (end < 0) return { data: {}, body: src };
  const after = src.indexOf('\n', end + 4);
  const yaml = src.slice(4, end);
  const body = after < 0 ? '' : src.slice(after + 1);
  const data = {};
  const lines = yaml.split('\n');
  let curKey = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const item = /^\s+-\s*(.*)$/.exec(line) || (curKey && /^-\s+(.*)$/.exec(line));
    if (item && curKey) {
      if (!Array.isArray(data[curKey])) data[curKey] = data[curKey] === '' || data[curKey] == null ? [] : [data[curKey]];
      data[curKey].push(parseScalar(item[1]));
      continue;
    }
    const kv = /^([^:#][^:]*?):(?:\s+(.*)|\s*)$/.exec(line);
    if (kv) {
      curKey = kv[1].trim();
      const val = kv[2] ?? '';
      if (val === '|' || val === '>') {
        const buf = [];
        while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || !lines[i + 1].trim())) buf.push(lines[++i].replace(/^\s{2}/, ''));
        data[curKey] = val === '|' ? buf.join('\n').trimEnd() : buf.join(' ').trim();
      } else data[curKey] = parseScalar(val);
    }
  }
  return { data, body };
}

function yamlScalar(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const s = String(v);
  if (s === '' || /[:#\[\]{},&*!|>'"%@`\n]|^\s|\s$|^-|^(true|false|null|~|\d+(\.\d+)?)$/i.test(s)) return JSON.stringify(s);
  return s;
}

export function writeFrontMatter(data) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      if (!v.length) { lines.push(`${k}: []`); continue; }
      lines.push(`${k}:`);
      for (const x of v) lines.push(`  - ${yamlScalar(x)}`);
    } else lines.push(`${k}: ${yamlScalar(v)}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

// ---------- blocks -> markdown ----------

export function blocksToMarkdown(blocks, { mediaPath } = {}) {
  const out = [];
  let numCounters = [];
  let prevType = null;
  for (const b of blocks || []) {
    const pad = '  '.repeat(b.indent || 0);
    if (b.type !== 'num') numCounters = numCounters.slice(0, b.indent || 0);
    const listy = ['bullet', 'num', 'todo'].includes(b.type);
    if (out.length && !(listy && ['bullet', 'num', 'todo'].includes(prevType))) out.push('');
    const text = String(b.text ?? '');
    switch (b.type) {
      case 'h1': out.push('# ' + text); break;
      case 'h2': out.push('## ' + text); break;
      case 'h3': out.push('### ' + text); break;
      case 'bullet': out.push(pad + '- ' + text.replace(/\n/g, '\n' + pad + '  ')); break;
      case 'num': {
        const lvl = b.indent || 0;
        numCounters[lvl] = (numCounters[lvl] || 0) + 1;
        numCounters.length = lvl + 1;
        out.push(pad + numCounters[lvl] + '. ' + text.replace(/\n/g, '\n' + pad + '   '));
        break;
      }
      case 'todo': {
        let line = pad + '- [' + (b.checked ? 'x' : ' ') + '] ' + text;
        if (b.due) line += ` (due: ${b.due})`;
        if (b.priority) line += ' ' + '!'.repeat(b.priority);
        out.push(line);
        break;
      }
      case 'quote': out.push(text.split('\n').map(l => '> ' + l).join('\n')); break;
      case 'code': out.push('```' + (b.lang || ''), text, '```'); break;
      case 'divider': out.push('---'); break;
      case 'media': {
        const path = mediaPath ? mediaPath(b) : (b.name || 'file');
        const isImg = /^image\//.test(b.mime || '');
        out.push((isImg ? '!' : '') + `[${(b.name || 'file').replace(/[\[\]]/g, '')}](${encodeURI(path)})`);
        if (b.text) out.push('', b.text);
        break;
      }
      case 'chart': {
        const c = b.chart || {};
        out.push(`**Chart: ${c.title || 'Untitled'}** (${c.kind || 'bar'})`, '');
        out.push('| Label | Value |', '| --- | --- |');
        for (const r of c.rows || []) out.push(`| ${String(r[0] ?? '').replace(/\|/g, '\\|')} | ${r[1] ?? ''} |`);
        break;
      }
      default: out.push(pad ? pad + text : text);
    }
    prevType = b.type;
  }
  return out.join('\n') + '\n';
}

// ---------- markdown -> blocks ----------

/**
 * @param {string} md
 * @param {object} hooks
 *   rewriteInline(text) -> text   (e.g. convert [x](Other.md) into [[Other]])
 *   media(src, alt) -> block|null (create a media block for an image/file reference)
 */
export function markdownToBlocks(md, hooks = {}) {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  const rw = hooks.rewriteInline || (t => t);
  let para = null;
  const flush = () => { if (para) { blocks.push(newBlock('p', rw(para.join('\n')))); para = null; } };
  const indentOf = (ws) => {
    const w = ws.replace(/\t/g, '    ').length;
    return Math.min(6, Math.floor(w / 2));
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { flush(); continue; }
    let m;
    if ((m = /^(\s*)(```|~~~)\s*([\w+-]*)\s*$/.exec(line))) {
      flush();
      const fence = m[2];
      const buf = [];
      while (i + 1 < lines.length && !lines[i + 1].trim().startsWith(fence)) buf.push(lines[++i]);
      i++;
      blocks.push(newBlock('code', buf.join('\n'), m[3] ? { lang: m[3] } : {}));
      continue;
    }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      flush();
      const lvl = Math.min(3, m[1].length);
      blocks.push(newBlock('h' + lvl, rw(m[2].replace(/\s+#+\s*$/, ''))));
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); blocks.push(newBlock('divider', '')); continue; }
    if ((m = /^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/.exec(line))) {
      flush();
      let text = m[3];
      const extra = { indent: indentOf(m[1]), checked: m[2].toLowerCase() === 'x' };
      const due = /\s*\(due:\s*(\d{4}-\d{2}-\d{2})\)/.exec(text);
      if (due) { extra.due = due[1]; text = text.replace(due[0], ''); }
      const pr = /\s+(!{1,3})\s*$/.exec(text);
      if (pr) { extra.priority = pr[1].length; text = text.slice(0, pr.index); }
      blocks.push(newBlock('todo', rw(text), extra));
      continue;
    }
    if ((m = /^(\s*)!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(line)) && hooks.media) {
      flush();
      const mb = hooks.media(m[3], m[2]);
      if (mb) { blocks.push(mb); continue; }
    }
    if ((m = /^(\s*)[-*+]\s+(.*)$/.exec(line))) {
      flush();
      blocks.push(newBlock('bullet', rw(m[2]), { indent: indentOf(m[1]) }));
      continue;
    }
    if ((m = /^(\s*)\d{1,9}[.)]\s+(.*)$/.exec(line))) {
      flush();
      blocks.push(newBlock('num', rw(m[2]), { indent: indentOf(m[1]) }));
      continue;
    }
    if ((m = /^\s*>\s?(.*)$/.exec(line))) {
      flush();
      const buf = [m[1]];
      while (i + 1 < lines.length && /^\s*>/.test(lines[i + 1])) buf.push(lines[++i].replace(/^\s*>\s?/, ''));
      blocks.push(newBlock('quote', rw(buf.join('\n'))));
      continue;
    }
    // Continuation of a list item (indented text right after a list block)
    if (!para && blocks.length && /^\s{2,}\S/.test(line) && ['bullet', 'num', 'todo'].includes(blocks[blocks.length - 1].type)) {
      blocks[blocks.length - 1].text += '\n' + rw(line.trim());
      continue;
    }
    (para ||= []).push(line);
  }
  flush();
  return blocks;
}

/** Plain multi-line text pasted into the editor -> blocks (Markdown-aware). */
export function pasteToBlocks(text) {
  const t = String(text ?? '');
  if (!t.includes('\n')) return null;
  return markdownToBlocks(t);
}
