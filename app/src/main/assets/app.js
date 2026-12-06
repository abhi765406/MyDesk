(() => {
'use strict';
const L = window.Lib, A = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fdate = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const idb = {
  db: null,
  open() { return new Promise((ok, no) => { const r = indexedDB.open('mydesk', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { this.db = r.result; ok(); }; r.onerror = () => no(r.error); }); },
  get(k) { return new Promise(ok => { const q = this.db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(undefined); }); },
  set(k, v) { return new Promise(ok => { const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = () => ok(); }); }
};
let S = { docs: [], sheets: [], tasks: [], contacts: [], sig: '', theme: '' }, tm, pdfPages = [];
const save = () => { clearTimeout(tm); tm = setTimeout(() => { if (idb.db) idb.set('state', S); }, 300); };
function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }
const AND = window.Android;
if (AND) window.print = () => AND.print();
const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });
function download(b, n) { if (AND) { b64(b).then(d => { const r = AND.save(n, b.type || 'application/octet-stream', d); toast(String(r).startsWith('ERR') ? 'Save failed' : 'Saved to ' + r); }); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
async function share(b, n, t) {
  if (AND) { AND.share(n, t, await b64(b)); return; }
  const f = new File([b], n, { type: t });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: n }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  download(b, n);
}
function menu(items) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = '<div class="mbox">' + items.map((x, i) => `<button data-i="${i}">${x[0]}</button>`).join('') + '<button data-i="-1" class="mu">Cancel</button></div>';
  m.onclick = e => { const b = e.target.closest('button'); if (e.target === m || b) { m.remove(); if (b && +b.dataset.i >= 0) items[+b.dataset.i][1](); } };
  document.body.appendChild(m);
}
function printHTML(html) { let p = $('#pa'); if (!p) { p = document.createElement('div'); p.id = 'pa'; document.body.appendChild(p); } p.innerHTML = html; window.print(); }
const wordWrap = h => '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body>' + h + '</body></html>';
const safeName = s => (s || 'file').replace(/[^\w\- ]+/g, '_').trim() || 'file';
function fileToURL(file, max) {
  return new Promise((ok, no) => {
    const r = new FileReader(); r.onerror = no;
    r.onload = () => { const i = new Image(); i.onload = () => { const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ok(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.85)); }; i.onerror = no; i.src = r.result; };
    r.readAsDataURL(file);
  });
}

/* ---------------- HOME ---------------- */
function home() {
  const open = S.tasks.filter(t => !t.done).length;
  const rec = [...S.docs.map(d => ({ k: 'docs', i: '📄', ...d })), ...S.sheets.map(d => ({ k: 'sheets', i: '📊', ...d }))].sort((a, b) => b.t - a.t).slice(0, 5);
  A.innerHTML = '<h2>My Desk</h2><div class="grid">' + [['docs', '📄', 'Documents', S.docs.length + ' saved'], ['sheets', '📊', 'Spreadsheets', S.sheets.length + ' saved'], ['photos', '🖼️', 'Photo editor', 'Edit · make PDF'], ['mail', '✉️', 'Mail', 'Compose · share'], ['tasks', '✅', 'Tasks', open + ' open'], ['more', '⚙️', 'Backup & help', '']]
    .map(x => `<a class="tile" href="#${x[0]}"><span>${x[1]}</span><b>${x[2]}</b><small>${x[3]}</small></a>`).join('') + '</div><h3>Recent</h3>' +
    (rec.map(d => `<div class="row"><a href="#${d.k}/${d.id}"><b>${d.i} ${esc(d.title || d.name || 'Untitled')}</b><small>${fdate(d.t)}</small></a></div>`).join('') || '<p class="mu">Nothing yet. Start with a document or a spreadsheet.</p>');
}

/* ---------------- DOCUMENTS ---------------- */
function docs(id) {
  if (!id) {
    A.innerHTML = '<h2>Documents</h2><button class="pri" id="nd">＋ New document</button>' +
      ([...S.docs].sort((a, b) => b.t - a.t).map(d => `<div class="row"><a href="#docs/${d.id}"><b>${esc(d.title || 'Untitled')}</b><small>${fdate(d.t)}</small></a><button data-del="${d.id}">🗑</button></div>`).join('') || '<p class="mu">No documents yet.</p>');
    $('#nd').onclick = () => { const d = { id: uid(), title: '', html: '<p><br></p>', t: Date.now() }; S.docs.push(d); save(); location.hash = 'docs/' + d.id; };
    A.onclick = e => { const b = e.target.closest('[data-del]'); if (b && confirm('Delete this document?')) { S.docs = S.docs.filter(x => x.id !== b.dataset.del); save(); docs(); } };
    return;
  }
  const d = S.docs.find(x => x.id === id); if (!d) { location.hash = 'docs'; return; }
  const B = [['bold', '<b>B</b>'], ['italic', '<i>I</i>'], ['underline', '<u>U</u>'], ['strikeThrough', '<s>S</s>'], ['insertUnorderedList', '•'], ['insertOrderedList', '1.'], ['outdent', '⇤'], ['indent', '⇥'], ['justifyLeft', '⬅'], ['justifyCenter', '↔'], ['justifyRight', '➡'], ['justifyFull', '☰'], ['undo', '↶'], ['redo', '↷'], ['removeFormat', '✕']];
  const opt = (a, f) => a.map(x => `<option value="${x[0]}">${x[1]}</option>`).join('');
  A.innerHTML = `<a href="#docs">← Documents</a><input id="dt" class="ti" placeholder="Title" value="${esc(d.title)}"><div class="tb" id="tb">
  <select data-s="formatBlock">${opt([['p', 'Normal'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['blockquote', 'Quote']])}</select>
  <select data-s="fontName">${opt([['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Times New Roman', 'Times'], ['Courier New', 'Courier'], ['Verdana', 'Verdana']])}</select>
  <select data-s="fontSize">${opt([['2', 'Small'], ['3', 'Normal'], ['5', 'Large'], ['7', 'Huge']])}</select>
  <input type="color" data-k="foreColor" value="#000000" title="Text colour"><input type="color" data-k="hiliteColor" value="#ffff00" title="Highlight">
  ${B.map(x => `<button data-c="${x[0]}">${x[1]}</button>`).join('')}
  <button id="lk">🔗</button><button id="im">🖼️</button><button id="tbl">▦</button><button id="hr">―</button><button id="fr">🔍</button><input type="file" id="fi" accept="image/*" hidden></div>
  <div id="ed" class="paper" contenteditable="true"></div><div class="bar"><small id="wc"></small><button class="pri" id="ex">Export / Share ▾</button></div>`;
  const ed = $('#ed'); ed.innerHTML = d.html; let rng = null;
  const wc = () => { $('#wc').textContent = (ed.innerText.trim().match(/\S+/g) || []).length + ' words'; };
  const sync = () => { d.html = ed.innerHTML; d.t = Date.now(); wc(); save(); };
  const exec = (c, v) => { ed.focus(); if (rng) { const s = getSelection(); s.removeAllRanges(); s.addRange(rng); } document.execCommand(c, false, v); sync(); };
  document.onselectionchange = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) rng = s.getRangeAt(0).cloneRange(); };
  $('#tb').onmousedown = e => { if (e.target.closest('button')) e.preventDefault(); };
  $('#tb').onclick = e => { const b = e.target.closest('[data-c]'); if (b) exec(b.dataset.c); };
  $$('#tb [data-s]').forEach(s => s.onchange = () => exec(s.dataset.s, s.dataset.s === 'formatBlock' ? '<' + s.value + '>' : s.value));
  $$('#tb [data-k]').forEach(s => s.oninput = () => exec(s.dataset.k, s.value));
  ed.oninput = sync; $('#dt').oninput = e => { d.title = e.target.value; d.t = Date.now(); save(); }; wc();
  $('#lk').onclick = () => { const u = prompt('Link address', 'https://'); if (u) exec('createLink', u); };
  $('#hr').onclick = () => exec('insertHorizontalRule');
  $('#im').onclick = () => $('#fi').click();
  $('#fi').onchange = async e => { const f = e.target.files[0]; if (f) { try { exec('insertImage', await fileToURL(f, 1400)); } catch (x) { toast('Could not add image'); } } e.target.value = ''; };
  $('#tbl').onclick = () => { const r = +prompt('Rows', 3), c = +prompt('Columns', 3); if (r > 0 && c > 0 && r < 100 && c < 20) exec('insertHTML', '<table>' + ('<tr>' + '<td>&nbsp;</td>'.repeat(c) + '</tr>').repeat(r) + '</table><p><br></p>'); };
  $('#fr').onclick = () => {
    const a = prompt('Find'); if (!a) return; const b = prompt('Replace with', ''); if (b === null) return; let n = 0;
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(t => { if (t.nodeValue.includes(a)) { n += t.nodeValue.split(a).length - 1; t.nodeValue = t.nodeValue.split(a).join(b); } }); sync(); toast(n + ' replaced');
  };
  $('#ex').onclick = () => {
    const nm = safeName(d.title), wb = () => new Blob([wordWrap(ed.innerHTML)], { type: 'application/msword' });
    menu([['🖨 Print / Save as PDF', () => printHTML(ed.innerHTML)], ['📝 Word file (.doc)', () => download(wb(), nm + '.doc')], ['🌐 Web page (.html)', () => download(new Blob([wordWrap(ed.innerHTML)], { type: 'text/html' }), nm + '.html')],
      ['🔤 Plain text (.txt)', () => download(new Blob([ed.innerText]), nm + '.txt')], ['📤 Share (e.g. to Gmail)', () => share(wb(), nm + '.doc', 'application/msword')]]);
  };
}

/* ---------------- SPREADSHEETS ---------------- */
function sheets(id) {
  if (!id) {
    A.innerHTML = '<h2>Spreadsheets</h2><button class="pri" id="ns">＋ New spreadsheet</button>' +
      ([...S.sheets].sort((a, b) => b.t - a.t).map(d => `<div class="row"><a href="#sheets/${d.id}"><b>${esc(d.name || 'Untitled')}</b><small>${fdate(d.t)}</small></a><button data-del="${d.id}">🗑</button></div>`).join('') || '<p class="mu">No spreadsheets yet.</p>');
    $('#ns').onclick = () => { const d = { id: uid(), name: 'Untitled sheet', t: Date.now(), cells: {}, st: {}, rows: 60 }; S.sheets.push(d); save(); location.hash = 'sheets/' + d.id; };
    A.onclick = e => { const b = e.target.closest('[data-del]'); if (b && confirm('Delete this spreadsheet?')) { S.sheets = S.sheets.filter(x => x.id !== b.dataset.del); save(); sheets(); } };
    return;
  }
  const sh = S.sheets.find(x => x.id === id); if (!sh) { location.hash = 'sheets'; return; }
  let sel = 'A1'; const tds = {};
  A.innerHTML = `<a href="#sheets">← Spreadsheets</a><input id="sn" class="ti" value="${esc(sh.name)}">
  <div class="tb"><button id="bs" title="Auto-sum above">Σ</button><button id="bb"><b>B</b></button><button data-al="left">⬅</button><button data-al="center">↔</button><button data-al="right">➡</button><input type="color" id="bg" value="#ffffff" title="Fill"><button id="bx">✖ Clear</button><button id="br">＋ Rows</button><label class="btn" style="margin:2px">📥 CSV<input id="fi" type="file" accept=".csv,.tsv,.txt,text/csv" hidden></label><button class="pri" id="be">Export ▾</button></div>
  <div class="fbar"><b id="lb">A1</b><input id="fb" placeholder="Type a value or =formula, press Enter"></div><div class="gridwrap"><table id="g"></table></div>
  <small>Formulas: + - * / ^, SUM, AVERAGE, MIN, MAX, COUNT, IF, ROUND, ABS, SQRT, UPPER, LOWER, LEN, TODAY. Example: =SUM(A1:A5)*2</small>`;
  let h = '<tr><th></th>' + [...L.COLS].map(c => `<th>${c}</th>`).join('') + '</tr>';
  for (let r = 1; r <= sh.rows; r++) h += `<tr><th>${r}</th>` + [...L.COLS].map(c => `<td data-id="${c}${r}"></td>`).join('') + '</tr>';
  $('#g').innerHTML = h; $$('#g td').forEach(td => { tds[td.dataset.id] = td; });
  const paint = () => {
    const E = new L.Sheet(sh.cells);
    for (const k in tds) { const v = E.get(k), td = tds[k], s = sh.st[k] || {}; td.textContent = L.fmt(v); td.style.fontWeight = s.b ? '700' : ''; td.style.textAlign = s.al || (typeof v === 'number' ? 'right' : ''); td.style.background = s.bg || ''; td.classList.toggle('err', L.isErr(v)); }
  };
  const select = k => { if (tds[sel]) tds[sel].classList.remove('sel'); sel = k; tds[k].classList.add('sel'); $('#lb').textContent = k; $('#fb').value = sh.cells[k] || ''; };
  const put = v => { if (v === '') delete sh.cells[sel]; else sh.cells[sel] = v; sh.t = Date.now(); save(); paint(); };
  const sty = f => { const s = sh.st[sel] || (sh.st[sel] = {}); f(s); sh.t = Date.now(); save(); paint(); };
  $('#sn').oninput = e => { sh.name = e.target.value; sh.t = Date.now(); save(); };
  $('#g').onclick = e => { const td = e.target.closest('td'); if (!td) return; const was = sel === td.dataset.id; select(td.dataset.id); if (was) $('#fb').focus(); };
  $('#fb').onkeydown = e => { if (e.key === 'Enter') { put(e.target.value); const m = /^([A-Z])(\d+)$/.exec(sel); select(m[1] + Math.min(sh.rows, +m[2] + 1)); e.target.blur(); } };
  $('#fb').onblur = () => { if ($('#fb').value !== (sh.cells[sel] || '')) put($('#fb').value); };
  $('#bs').onclick = () => {
    const m = /^([A-Z])(\d+)$/.exec(sel), c = m[1], r = +m[2] - 1, E = new L.Sheet(sh.cells); let top = r;
    while (top >= 1 && typeof E.get(c + top) === 'number') top--; top++;
    if (top > r) return toast('No numbers above this cell'); put('=SUM(' + c + top + ':' + c + r + ')'); select(sel);
  };
  $('#bb').onclick = () => sty(s => { s.b = !s.b; });
  $$('[data-al]').forEach(b => b.onclick = () => sty(s => { s.al = b.dataset.al; }));
  $('#bg').oninput = e => sty(s => { s.bg = e.target.value; });
  $('#bx').onclick = () => { delete sh.st[sel]; put(''); $('#fb').value = ''; };
  $('#br').onclick = () => { sh.rows = Math.min(500, sh.rows + 30); save(); sheets(id); };
  $('#fi').onchange = e => {
    const f = e.target.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { const rows = L.parseCSV(String(r.result)).slice(0, 500); rows.forEach((row, i) => row.slice(0, 26).forEach((v, j) => { if (v !== '') sh.cells[L.COLS[j] + (i + 1)] = v; })); sh.rows = Math.max(sh.rows, rows.length); save(); sheets(id); toast('Imported ' + rows.length + ' rows'); };
    r.readAsText(f);
  };
  const table = () => {
    const E = new L.Sheet(sh.cells); let mr = 0, mc = 0;
    for (const k in sh.cells) { const m = /^([A-Z])(\d+)$/.exec(k); if (m && sh.cells[k] !== '') { mr = Math.max(mr, +m[2]); mc = Math.max(mc, L.COLS.indexOf(m[1]) + 1); } }
    const rows = []; for (let r = 1; r <= mr; r++) { const row = []; for (let c = 0; c < mc; c++) row.push(L.fmt(E.get(L.COLS[c] + r))); rows.push(row); } return rows;
  };
  const html = () => '<table border="1">' + table().map(r => '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</table>';
  $('#be').onclick = () => {
    const nm = safeName(sh.name), csv = () => new Blob(['\ufeff' + L.toCSV(table())], { type: 'text/csv' });
    menu([['📄 CSV file', () => download(csv(), nm + '.csv')], ['📗 Excel file (.xls)', () => download(new Blob([wordWrap(html())], { type: 'application/vnd.ms-excel' }), nm + '.xls')], ['🖨 Print / Save as PDF', () => printHTML('<h3>' + esc(sh.name) + '</h3>' + html())], ['📤 Share CSV', () => share(csv(), nm + '.csv', 'text/csv')]]);
  };
  paint(); select('A1');
}

/* ---------------- PHOTOS ---------------- */
function photos() {
  A.innerHTML = `<h2>Photo editor</h2><div class="tb"><label class="btn">📂 Open<input id="fo" type="file" accept="image/*" hidden></label><label class="btn">📷 Camera<input id="fc" type="file" accept="image/*" capture="environment" hidden></label>
  <button data-a="rl">⟲</button><button data-a="rr">⟳</button><button data-a="fh">⇋</button><button data-a="fv">⇅</button><button data-m="crop" id="mc">Crop</button><button data-a="size">Resize</button><button data-m="text">Text</button><button data-m="draw">Draw</button><button data-a="undo">Undo</button></div>
  <div class="tb"><label style="display:inline">Colour <input type="color" id="pc" value="#ff0000"></label> <label style="display:inline">Size <input type="range" id="ps" min="1" max="30" value="6" style="width:110px"></label> <small id="hint"></small></div>
  <div id="wrap"><canvas id="cv" width="800" height="500"></canvas><div id="box" hidden></div></div>
  <div class="card"><b>Adjust</b><div class="tb">
  ${[['b', 'Brightness', 0, 200, 100], ['c', 'Contrast', 0, 200, 100], ['s', 'Colour', 0, 200, 100], ['bl', 'Blur', 0, 10, 0], ['g', 'Grayscale', 0, 100, 0], ['se', 'Sepia', 0, 100, 0]].map(x => `<label style="width:48%">${x[1]}<input type="range" data-f="${x[0]}" min="${x[2]}" max="${x[3]}" value="${x[4]}"></label>`).join('')}
  </div><button class="pri" id="ap">Apply adjustments</button><button id="rs">Reset sliders</button></div>
  <div class="card"><b>Save</b><div class="tb"><select id="ft" style="width:auto"><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select>
  <label style="display:inline">Quality <input type="range" id="qa" min="30" max="100" value="90" style="width:100px"></label></div>
  <button class="pri" id="dl">Download</button><button id="sh">Share</button><hr><b>Make a PDF</b><br><button id="pa1">＋ Add this image as a page</button><button id="pd">Download PDF (<span id="pn">${pdfPages.length}</span> pages)</button><button id="pc2">Clear PDF</button></div>`;
  const cv = $('#cv'), ctx = cv.getContext('2d'), wrap = $('#wrap'), box = $('#box'), hist = [];
  let mode = '', rect = null, down = false, st = null, last = null;
  ctx.fillStyle = '#888'; ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Open a photo or take one to start', 400, 250); ctx.textAlign = 'start';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const push = () => { const c = mk(cv.width, cv.height); c.getContext('2d').drawImage(cv, 0, 0); hist.push(c); if (hist.length > 8) hist.shift(); };
  const xform = (fn, w, h) => { push(); const t = mk(w, h); fn(t.getContext('2d')); cv.width = w; cv.height = h; ctx.drawImage(t, 0, 0); };
  const flat = () => { const t = mk(cv.width, cv.height), x = t.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(cv, 0, 0); return t; };
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
  const filt = () => { const v = k => $(`[data-f=${k}]`).value; return `brightness(${v('b')}%) contrast(${v('c')}%) saturate(${v('s')}%) blur(${v('bl')}px) grayscale(${v('g')}%) sepia(${v('se')}%)`; };
  const setMode = m => {
    if (m === 'crop' && mode === 'crop') { if (rect && rect.w > 5 && rect.h > 5) { push(); const t = mk(Math.round(rect.w), Math.round(rect.h)); t.getContext('2d').drawImage(cv, -rect.x, -rect.y); cv.width = t.width; cv.height = t.height; ctx.drawImage(t, 0, 0); } rect = null; box.hidden = true; m = ''; }
    else if (m === mode) m = '';
    mode = m; wrap.style.touchAction = m ? 'none' : 'auto';
    $$('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m)); $('#mc').textContent = m === 'crop' ? '✔ Apply crop' : 'Crop';
    $('#hint').textContent = { crop: 'Drag on the image, then tap Apply crop', text: 'Tap where the text should go', draw: 'Draw with your finger' }[m] || '';
  };
  async function open(f) {
    if (!f) return;
    try { const bm = await createImageBitmap(f), k = Math.min(1, 2400 / Math.max(bm.width, bm.height)); push(); cv.width = Math.round(bm.width * k); cv.height = Math.round(bm.height * k); ctx.drawImage(bm, 0, 0, cv.width, cv.height); }
    catch (e) { toast('Cannot open that image'); }
  }
  $('#fo').onchange = e => { open(e.target.files[0]); e.target.value = ''; }; $('#fc').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
  $$('[data-m]').forEach(b => b.onclick = () => setMode(b.dataset.m));
  $$('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a, w = cv.width, h = cv.height;
    if (a === 'rr') xform(x => { x.translate(h, 0); x.rotate(Math.PI / 2); x.drawImage(cv, 0, 0); }, h, w);
    else if (a === 'rl') xform(x => { x.translate(0, w); x.rotate(-Math.PI / 2); x.drawImage(cv, 0, 0); }, h, w);
    else if (a === 'fh') xform(x => { x.translate(w, 0); x.scale(-1, 1); x.drawImage(cv, 0, 0); }, w, h);
    else if (a === 'fv') xform(x => { x.translate(0, h); x.scale(1, -1); x.drawImage(cv, 0, 0); }, w, h);
    else if (a === 'size') { const nw = Math.round(+prompt('New width in pixels (height follows)', w)); if (nw > 0 && nw < 8000) { const nh = Math.round(h * nw / w); xform(x => x.drawImage(cv, 0, 0, nw, nh), nw, nh); } }
    else if (a === 'undo') { const c = hist.pop(); if (c) { cv.width = c.width; cv.height = c.height; ctx.drawImage(c, 0, 0); } else toast('Nothing to undo'); }
  });
  wrap.onpointerdown = e => {
    if (!mode) return; e.preventDefault(); wrap.setPointerCapture(e.pointerId); const p = pos(e); down = true; st = p; last = p;
    if (mode === 'draw') push();
    if (mode === 'text') { down = false; const t = prompt('Text to add'); if (t) { push(); ctx.fillStyle = $('#pc').value; ctx.font = 'bold ' + (+$('#ps').value * 4 + 12) * cv.width / 600 + 'px sans-serif'; ctx.textBaseline = 'top'; ctx.fillText(t, p.x, p.y); } }
  };
  wrap.onpointermove = e => {
    if (!down) return; const p = pos(e);
    if (mode === 'draw') { ctx.strokeStyle = $('#pc').value; ctx.lineWidth = +$('#ps').value * cv.width / 600; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; }
    else if (mode === 'crop') { rect = { x: Math.min(st.x, p.x), y: Math.min(st.y, p.y), w: Math.abs(p.x - st.x), h: Math.abs(p.y - st.y) }; box.hidden = false; box.style.cssText = `left:${rect.x / cv.width * 100}%;top:${rect.y / cv.height * 100}%;width:${rect.w / cv.width * 100}%;height:${rect.h / cv.height * 100}%`; }
  };
  wrap.onpointerup = () => { down = false; };
  $$('[data-f]').forEach(s => s.oninput = () => { cv.style.filter = filt(); });
  $('#rs').onclick = () => { $$('[data-f]').forEach(s => { s.value = s.defaultValue; }); cv.style.filter = ''; };
  $('#ap').onclick = () => { push(); const t = mk(cv.width, cv.height), x = t.getContext('2d'); x.filter = filt(); x.drawImage(cv, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(t, 0, 0); $('#rs').click(); };
  const blob = cb => cv.toBlob(cb, $('#ft').value, +$('#qa').value / 100);
  const ext = () => ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[$('#ft').value]);
  $('#dl').onclick = () => blob(b => download(b, 'photo.' + ext())); $('#sh').onclick = () => blob(b => share(b, 'photo.' + ext(), $('#ft').value));
  $('#pa1').onclick = () => { const u = flat().toDataURL('image/jpeg', 0.92).split(',')[1], bin = atob(u), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); pdfPages.push({ jpeg: a, iw: cv.width, ih: cv.height }); $('#pn').textContent = pdfPages.length; toast('Page ' + pdfPages.length + ' added'); };
  $('#pd').onclick = () => { if (!pdfPages.length) return toast('Add at least one page'); const b = new Blob([L.pdf(pdfPages)], { type: 'application/pdf' }); menu([['⬇ Download PDF', () => download(b, 'document.pdf')], ['📤 Share PDF', () => share(b, 'document.pdf', 'application/pdf')]]); };
  $('#pc2').onclick = () => { pdfPages = []; $('#pn').textContent = 0; };
}

/* ---------------- MAIL ---------------- */
function mail() {
  const T = { blank: ['', ''], leave: ['Leave application', 'Dear Sir/Madam,\n\nI would like to request leave from [start date] to [end date] due to [reason].\n\nKindly approve my request.\n\nThank you.'], followup: ['Follow-up: [topic]', 'Hi [Name],\n\nI am following up on [topic]. Could you please share an update at your earliest convenience?\n\nThanks.'], meeting: ['Meeting request: [topic]', 'Hi [Name],\n\nCould we schedule a meeting on [date] at [time] to discuss [topic]? Please let me know what suits you.\n\nThanks.'], invoice: ['Payment reminder: invoice [no.]', 'Dear [Name],\n\nThis is a gentle reminder that invoice [no.] for [amount] was due on [date]. Kindly arrange the payment.\n\nThank you.'], thanks: ['Thank you', 'Hi [Name],\n\nThank you for [reason]. I really appreciate it.\n\nRegards.'] };
  const names = { blank: 'Blank', leave: 'Leave application', followup: 'Follow-up', meeting: 'Meeting request', invoice: 'Payment reminder', thanks: 'Thank you' };
  A.innerHTML = `<h2>Mail</h2><div class="card"><label>Template</label><select id="mt">${Object.keys(T).map(k => `<option value="${k}">${names[k]}</option>`).join('')}</select>
  <label>To (separate with commas)</label><input id="to" list="cl"><datalist id="cl">${S.contacts.map(c => `<option value="${esc(c.email)}">${esc(c.name)}</option>`).join('')}</datalist>
  <label>Cc</label><input id="cc"><label>Subject</label><input id="sj"><label>Message</label><textarea id="bd"></textarea>
  <button class="pri" id="mo">📧 Open in mail app</button><button id="ms">📎 Share / attach files</button><button id="mc">📋 Copy</button><input type="file" id="mf" multiple hidden>
  <p><small>Your mail app (Gmail etc.) sends the message. "Share / attach" lets you pick files and send them through any app.</small></p></div>
  <div class="card"><b>Contacts</b><div class="tb"><input id="cn" placeholder="Name" style="width:40%"><input id="ce" placeholder="Email" style="width:45%"><button id="ca">＋</button></div>
  ${S.contacts.map((c, i) => `<div class="row"><a data-add="${esc(c.email)}"><b>${esc(c.name)}</b><small>${esc(c.email)}</small></a><button data-dc="${i}">🗑</button></div>`).join('') || '<small>No contacts yet.</small>'}</div>`;
  $('#mt').onchange = e => { const t = T[e.target.value]; $('#sj').value = t[0]; $('#bd').value = t[1]; };
  const body = () => $('#bd').value + (S.sig ? '\n\n-- \n' + S.sig : '');
  $('#mo').onclick = () => {
    const q = []; if ($('#cc').value) q.push('cc=' + encodeURIComponent($('#cc').value)); q.push('subject=' + encodeURIComponent($('#sj').value)); q.push('body=' + encodeURIComponent(body()));
    if (body().length > 1800) toast('Long message: if it is cut off, use Share instead');
    location.href = 'mailto:' + encodeURIComponent($('#to').value).replace(/%2C/g, ',').replace(/%40/g, '@') + '?' + q.join('&');
  };
  $('#ms').onclick = () => (AND ? AND.attach($('#sj').value, body()) : $('#mf').click());
  $('#mf').onchange = async e => {
    const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
    try { if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files, title: $('#sj').value, text: body() }); else toast('This browser cannot attach files. Use Chrome on Android.'); } catch (x) { if (x.name !== 'AbortError') toast('Sharing failed'); }
  };
  $('#mc').onclick = () => { try { if (AND) AND.copy($('#sj').value + '\n\n' + body()); else navigator.clipboard.writeText($('#sj').value + '\n\n' + body()); toast('Copied'); } catch (e) { toast('Copy not available'); } };
  $('#ca').onclick = () => { const n = $('#cn').value.trim(), m = $('#ce').value.trim(); if (!m.includes('@')) return toast('Enter a valid email'); S.contacts.push({ name: n || m, email: m }); save(); mail(); };
  A.onclick = e => { const d = e.target.closest('[data-dc]'); if (d) { S.contacts.splice(+d.dataset.dc, 1); save(); mail(); return; } const a = e.target.closest('[data-add]'); if (a) { const t = $('#to'); t.value = t.value ? t.value + ',' + a.dataset.add : a.dataset.add; } };
}

/* ---------------- TASKS ---------------- */
let tf = 'open';
function tasks() {
  const today = new Date().toISOString().slice(0, 10);
  const list = S.tasks.filter(t => tf === 'all' || (tf === 'open' ? !t.done : t.done)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1);
  A.innerHTML = `<h2>Tasks</h2><div class="card"><input id="tx" placeholder="New task"><div class="tb"><input type="date" id="td" style="width:auto"><select id="tp" style="width:auto"><option value="1">High</option><option value="2" selected>Normal</option><option value="3">Low</option></select><button class="pri" id="ta">＋ Add</button></div></div>
  <div class="tb">${['open', 'done', 'all'].map(f => `<button data-f="${f}" class="${tf === f ? 'on' : ''}">${f}</button>`).join('')}</div>` +
    (list.map(t => `<div class="row"><label style="display:flex;gap:8px;align-items:center;margin:0;flex:1" class="t ${t.done ? 'done' : ''}"><input type="checkbox" data-k="${t.id}" ${t.done ? 'checked' : ''} style="width:20px;height:20px"><span>${t.p === '1' ? '🔴 ' : ''}${esc(t.text)}<br><small class="${!t.done && t.due && t.due < today ? 'late' : ''}">${t.due || ''}${!t.done && t.due && t.due < today ? ' · overdue' : ''}</small></span></label><button data-x="${t.id}">🗑</button></div>`).join('') || '<p class="mu">Nothing here.</p>');
  $('#ta').onclick = () => { const x = $('#tx').value.trim(); if (!x) return; S.tasks.push({ id: uid(), text: x, due: $('#td').value, p: $('#tp').value, done: false }); save(); tasks(); };
  A.onclick = e => {
    const f = e.target.closest('[data-f]'); if (f) { tf = f.dataset.f; return tasks(); }
    const x = e.target.closest('[data-x]'); if (x) { S.tasks = S.tasks.filter(t => t.id !== x.dataset.x); save(); return tasks(); }
    const k = e.target.closest('[data-k]'); if (k) { const t = S.tasks.find(t => t.id === k.dataset.k); t.done = k.checked; save(); tasks(); }
  };
}

/* ---------------- MORE ---------------- */
function more() {
  A.innerHTML = `<h2>Settings & backup</h2><div class="card"><b>Appearance</b><select id="th"><option value="">Automatic</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
  <div class="card"><b>Mail signature</b><textarea id="sg" style="min-height:80px"></textarea></div>
  <div class="card"><b>Backup</b><p><small>Everything is stored only on this device. Download a backup file regularly and keep it somewhere safe.</small></p><button class="pri" id="bk">⬇ Download backup</button><label class="btn">⬆ Restore backup<input id="rs" type="file" accept=".json" hidden></label><p><small id="us"></small></p></div>
  <div class="card help"><b>How to use</b><ul><li><b>Documents:</b> type, format, add images and tables. Export to Word (.doc), HTML or text; "Print / Save as PDF" makes a PDF.</li><li><b>Spreadsheets:</b> tap a cell, tap it again (or the bar) to type. Start with = for formulas. Import and export CSV or Excel.</li><li><b>Photos:</b> crop, rotate, resize, adjust, draw, add text. Add several images as pages and download one PDF.</li><li><b>Mail:</b> write with templates and open your mail app, or share files through it.</li><li><b>Install:</b> in Chrome open the menu and choose Install app / Add to Home screen. It then works offline.</li></ul>
  <p><small>Not included: opening .docx / .xlsx / existing PDFs, or sending mail without your mail app.</small></p></div>`;
  $('#th').value = S.theme; $('#th').onchange = e => { S.theme = e.target.value; document.documentElement.dataset.theme = S.theme; save(); };
  $('#sg').value = S.sig; $('#sg').oninput = e => { S.sig = e.target.value; save(); };
  $('#bk').onclick = () => download(new Blob([JSON.stringify(S)], { type: 'application/json' }), 'mydesk-backup-' + new Date().toISOString().slice(0, 10) + '.json');
  $('#rs').onchange = e => {
    const f = e.target.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); if (!Array.isArray(d.docs) || !Array.isArray(d.sheets)) throw 0; if (confirm('Replace everything on this device with the backup?')) { S = Object.assign({ docs: [], sheets: [], tasks: [], contacts: [], sig: '', theme: '' }, d); save(); document.documentElement.dataset.theme = S.theme; toast('Backup restored'); more(); } } catch (x) { toast('That is not a valid backup file'); } };
    r.readAsText(f);
  };
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(s => { $('#us').textContent = 'Storage used: ' + (s.usage / 1048576).toFixed(1) + ' MB'; });
}

/* ---------------- ROUTER ---------------- */
const VIEWS = { home, docs, sheets, photos, mail, tasks, more };
function route() {
  document.onselectionchange = null; A.onclick = null;
  const [v, id] = (location.hash.slice(1) || 'home').split('/');
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  (VIEWS[v] || home)(id); window.scrollTo(0, 0);
}
(async () => {
  try { await idb.open(); const s = await idb.get('state'); if (s) S = Object.assign(S, s); } catch (e) { toast('Storage unavailable: changes will not be saved'); }
  document.documentElement.dataset.theme = S.theme || '';
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  window.addEventListener('hashchange', route); route();
  if (!AND && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
