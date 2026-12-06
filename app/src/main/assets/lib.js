/* MyDesk core: spreadsheet engine, CSV, PDF writer (no DOM needed). */
(function (g) {
  const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const num = a => a.flat(Infinity).filter(x => typeof x === 'number' && !isNaN(x));
  const sum = n => n.reduce((x, y) => x + y, 0);
  const F = {
    SUM: (...a) => sum(num(a)),
    AVERAGE: (...a) => { const n = num(a); return n.length ? sum(n) / n.length : '#DIV/0'; },
    MIN: (...a) => { const n = num(a); return n.length ? Math.min(...n) : 0; },
    MAX: (...a) => { const n = num(a); return n.length ? Math.max(...n) : 0; },
    COUNT: (...a) => num(a).length,
    IF: (c, a, b) => (c ? a : (b === undefined ? false : b)),
    ROUND: (x, d = 0) => { const p = Math.pow(10, d); return Math.round(x * p) / p; },
    ABS: Math.abs, SQRT: Math.sqrt, POWER: Math.pow,
    UPPER: s => String(s).toUpperCase(), LOWER: s => String(s).toLowerCase(), LEN: s => String(s).length,
    TODAY: () => new Date().toISOString().slice(0, 10),
    AND: (...a) => a.every(Boolean), OR: (...a) => a.some(Boolean), NOT: x => !x, PI: () => Math.PI
  };
  const OK = new Set(Object.keys(F).concat(['V', 'R', 'TRUE', 'FALSE']));
  const parse = s => { const m = /^([A-Z])(\d{1,3})$/.exec(s); if (!m) throw new Error('#REF'); return { c: COLS.indexOf(m[1]), r: +m[2] - 1 }; };
  const isErr = x => typeof x === 'string' && /^#[A-Z/0!]+$/.test(x);

  class Sheet {
    constructor(cells) { this.cells = cells || {}; this.cache = {}; this.stack = new Set(); }
    get(id) {
      if (id in this.cache) return this.cache[id];
      const raw = this.cells[id]; let v;
      if (raw === undefined || raw === '') v = '';
      else if (typeof raw === 'string' && raw[0] === '=') {
        if (this.stack.has(id)) throw new Error('#CIRC');
        this.stack.add(id);
        try { v = this.ev(raw.slice(1)); } catch (e) { v = (e && e.message && e.message[0] === '#') ? e.message : '#ERR'; }
        this.stack.delete(id);
      } else { const t = String(raw).trim(); v = (t !== '' && !isNaN(t)) ? +t : String(raw); }
      return (this.cache[id] = v);
    }
    ev(f) {
      const me = this;
      const V = id => { const x = me.get(id); if (isErr(x)) throw new Error(x); return x === '' ? 0 : x; };
      const R = (a, b) => {
        const p = parse(a), q = parse(b), out = [];
        for (let r = Math.min(p.r, q.r); r <= Math.max(p.r, q.r); r++)
          for (let c = Math.min(p.c, q.c); c <= Math.max(p.c, q.c); c++) out.push(me.get(COLS[c] + (r + 1)));
        return out;
      };
      const src = (f.match(/"[^"]*"|[^"]+/g) || []).map(s => {
        if (s[0] === '"') return JSON.stringify(s.slice(1, -1));
        let t = s.toUpperCase();
        if (!/^[A-Z0-9_\s+\-*\/().,<>=!&|^%:]*$/.test(t)) throw new Error('#ERR');
        t = t.replace(/([A-Z]\d{1,3}):([A-Z]\d{1,3})|\b([A-Z]\d{1,3})\b/g, (m, a, b, c) => (a ? `R("${a}","${b}")` : `V("${c}")`));
        t = t.replace(/<>/g, '!=').replace(/(?<![<>!=])=(?!=)/g, '==').replace(/\^/g, '**').replace(/&/g, '+""+');
        (t.replace(/"[^"]*"/g, '').match(/[A-Z_][A-Z0-9_]*/g) || []).forEach(w => { if (!OK.has(w)) throw new Error('#NAME'); });
        return t;
      }).join('');
      return new Function('V', 'R', 'F', '"use strict";const {' + Object.keys(F).join(',') + '}=F;const TRUE=true,FALSE=false;return (' + src + ')')(V, R, F);
    }
  }

  function fmt(v) {
    if (typeof v === 'number') return isFinite(v) ? String(+v.toFixed(10)) : '#NUM';
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (Array.isArray(v)) return fmt(v[0]);
    return v == null ? '' : String(v);
  }

  function parseCSV(t) {
    const first = t.split(/\r?\n/)[0] || '';
    const d = [',', ';', '\t'].map(x => [x, first.split(x).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let r = [], c = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"') q = true;
      else if (ch === d) { r.push(c); c = ''; }
      else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; }
      else if (ch !== '\r') c += ch;
    }
    if (c !== '' || r.length) { r.push(c); rows.push(r); }
    return rows;
  }
  const toCSV = rows => rows.map(r => r.map(x => { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(',')).join('\r\n');

  /** pages: [{jpeg:Uint8Array, iw, ih}] -> Uint8Array PDF (A4, image fitted, auto portrait/landscape) */
  function pdf(pages) {
    const enc = new TextEncoder(), parts = [], off = []; let len = 0;
    const P = b => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; };
    const O = (n, f) => { off[n] = len; P(n + ' 0 obj\n'); f(); P('\nendobj\n'); };
    P('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
    const N = pages.length, M = 2 + 3 * N;
    O(1, () => P('<</Type/Catalog/Pages 2 0 R>>'));
    O(2, () => P('<</Type/Pages/Count ' + N + '/Kids[' + pages.map((_, i) => (3 + 3 * i) + ' 0 R').join(' ') + ']>>'));
    pages.forEach((pg, i) => {
      const p = 3 + 3 * i, land = pg.iw > pg.ih, W = land ? 842 : 595, H = land ? 595 : 842, m = 24;
      const s = Math.min((W - 2 * m) / pg.iw, (H - 2 * m) / pg.ih);
      const dw = +(pg.iw * s).toFixed(2), dh = +(pg.ih * s).toFixed(2), x = +((W - dw) / 2).toFixed(2), y = +((H - dh) / 2).toFixed(2);
      const c = 'q ' + dw + ' 0 0 ' + dh + ' ' + x + ' ' + y + ' cm /Im0 Do Q';
      O(p, () => P('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']/Resources<</XObject<</Im0 ' + (p + 2) + ' 0 R>>>>/Contents ' + (p + 1) + ' 0 R>>'));
      O(p + 1, () => P('<</Length ' + c.length + '>>\nstream\n' + c + '\nendstream'));
      O(p + 2, () => { P('<</Type/XObject/Subtype/Image/Width ' + pg.iw + '/Height ' + pg.ih + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + pg.jpeg.length + '>>\nstream\n'); P(pg.jpeg); P('\nendstream'); });
    });
    const xo = len; P('xref\n0 ' + (M + 1) + '\n0000000000 65535 f \n');
    for (let i = 1; i <= M; i++) P(String(off[i]).padStart(10, '0') + ' 00000 n \n');
    P('trailer\n<</Size ' + (M + 1) + '/Root 1 0 R>>\nstartxref\n' + xo + '\n%%EOF');
    const out = new Uint8Array(len); let o = 0; parts.forEach(u => { out.set(u, o); o += u.length; });
    return out;
  }

  g.Lib = { Sheet, fmt, parseCSV, toCSV, pdf, COLS, isErr };
  if (typeof module !== 'undefined') module.exports = g.Lib;
})(typeof window !== 'undefined' ? window : globalThis);
