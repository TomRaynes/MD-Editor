const editor = document.getElementById('editor');
const preview = document.getElementById('preview');
const editBtn = document.getElementById('mode-edit');
const previewBtn = document.getElementById('mode-preview');
const sandbox = document.getElementById('mermaid-sandbox');
const editWrap = document.getElementById('edit-wrap');
const marks = document.getElementById('editor-marks');
const findBar = document.getElementById('find');
const findInput = document.getElementById('find-input');
const findCount = document.getElementById('find-count');

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'default',
});

let saved = '';
let previewing = false;
let renderCount = 0;
let docUrl = null; // file:// URL of the open document

const markDirty = () => window.api?.setDirty(editor.value !== saved);
editor.addEventListener('input', markDirty);

// Builds off-screen and swaps in at once, so diagrams never show half-rendered.
async function render(text = editor.value) {
  const out = document.createElement('div');
  out.innerHTML = DOMPurify.sanitize(marked.parse(text));
  // Relative image/GIF/video/audio paths are relative to the document, not to the app.
  if (docUrl) for (const el of out.querySelectorAll('[src]')) el.src = new URL(el.getAttribute('src'), docUrl).href;
  // ```mermaid fenced blocks -> diagrams (class diagrams and every other mermaid type)
  for (const code of out.querySelectorAll('code.language-mermaid')) {
    const id = `mermaid-${renderCount++}`;
    const div = document.createElement('div');
    try {
      div.className = 'mermaid';
      div.innerHTML = (await mermaid.render(id, code.textContent, sandbox)).svg;
    } catch (e) {
      document.getElementById(`d${id}`)?.remove(); // mermaid leaves its temp node behind on errors
      div.className = 'mermaid-error';
      div.textContent = `Mermaid error: ${e.message ?? e}`;
    }
    code.parentElement.replaceWith(div);
  }
  preview.replaceChildren(...out.childNodes);
}

function show(toPreview) {
  previewing = toPreview;
  editWrap.hidden = editor.hidden = previewing;
  preview.hidden = !previewing;
  editBtn.setAttribute('aria-pressed', !previewing);
  previewBtn.setAttribute('aria-pressed', previewing);
  if (!previewing && findBar.hidden) editor.focus();
  refreshFind(true);
}

async function setMode(toPreview) {
  if (toPreview === previewing) return;
  if (toPreview) await render();
  show(toPreview);
}

const toggleMode = () => setMode(!previewing);

// Opened files show rendered; empty ones (and File > New) start in the editor.
// Render before touching the editor so the new text never flashes up in edit view.
async function load(text) {
  let toPreview = text.trim() !== '';
  if (toPreview) await render(text).catch(() => (toPreview = false)); // never leave the window unshown
  editor.value = saved = text;
  markDirty();
  show(toPreview);
  window.api?.loaded();
}

// File changed by another app: swap the content in place, keeping the current view, cursor and scroll.
async function reload(text) {
  if (previewing) await render(text);
  const { selectionStart, selectionEnd, scrollTop } = editor;
  editor.value = saved = text;
  editor.setSelectionRange(selectionStart, selectionEnd);
  editor.scrollTop = scrollTop;
  markDirty();
  refreshFind();
}

// ---- Find (⌘F): case-insensitive, in whichever view is showing ----
let matches = []; // preview: Ranges over the rendered text; edit: [start, end] offsets into the editor text
let current = 0;

function collectMatches() {
  if (!findInput.value) return [];
  const re = new RegExp(findInput.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const spans = (text) => [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
  if (!previewing) return spans(editor.value);
  // shortcut: a match can't span formatting (e.g. "bo**ld**"); upgrade by searching preview.textContent and mapping back to nodes.
  const ranges = [];
  const walker = document.createTreeWalker(preview, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    for (const [start, end] of spans(node.data)) {
      const range = new Range();
      range.setStart(node, start);
      range.setEnd(node, end);
      ranges.push(range);
    }
  }
  return ranges;
}

function paintFind(scrollToCurrent) {
  const n = matches.length;
  findCount.textContent = !findInput.value ? '' : n ? `${current + 1} of ${n}` : 'No results';
  CSS.highlights.clear();
  marks.replaceChildren();
  if (findBar.hidden || !n) return;

  if (previewing) {
    const currentHighlight = new Highlight(matches[current]);
    currentHighlight.priority = 1;
    CSS.highlights.set('find', new Highlight(...matches));
    CSS.highlights.set('find-current', currentHighlight);
    if (scrollToCurrent) {
      const r = matches[current].getBoundingClientRect();
      preview.scrollTop += r.top - preview.getBoundingClientRect().top - preview.clientHeight / 2;
    }
    return;
  }

  const text = editor.value;
  const parts = [];
  let pos = 0;
  matches.forEach(([start, end], i) => {
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, end);
    if (i === current) mark.className = 'current';
    parts.push(text.slice(pos, start), mark);
    pos = end;
  });
  parts.push(`${text.slice(pos)}\n`); // textareas keep room for a trailing newline; the mirror must too
  marks.replaceChildren(...parts);
  if (scrollToCurrent) {
    editor.setSelectionRange(...matches[current]); // so closing find leaves the match selected
    editor.scrollTop = marks.querySelector('.current').offsetTop - editor.clientHeight / 2;
  }
  marks.scrollTop = editor.scrollTop;
}

function refreshFind(fromStart) {
  if (findBar.hidden) return;
  matches = collectMatches();
  current = fromStart ? 0 : Math.max(0, Math.min(current, matches.length - 1));
  paintFind(fromStart);
}

function openFind() {
  findBar.hidden = false;
  findInput.focus();
  findInput.select();
  refreshFind(true);
}

function closeFind() {
  findBar.hidden = true;
  paintFind();
  if (!previewing) editor.focus();
}

function stepFind(dir) {
  if (findBar.hidden) return openFind();
  if (!matches.length) return;
  current = (current + dir + matches.length) % matches.length;
  paintFind(true);
}

findInput.addEventListener('input', () => refreshFind(true));
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') stepFind(e.shiftKey ? -1 : 1);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !findBar.hidden) closeFind();
});
document.getElementById('find-prev').addEventListener('click', () => stepFind(-1));
document.getElementById('find-next').addEventListener('click', () => stepFind(1));
document.getElementById('find-close').addEventListener('click', closeFind);
editor.addEventListener('input', () => refreshFind());
editor.addEventListener('scroll', () => { marks.scrollTop = editor.scrollTop; });

editBtn.addEventListener('click', () => setMode(false));
previewBtn.addEventListener('click', () => setMode(true));

window.api?.onFile((url) => { docUrl = url; });
window.api?.onLoad(load);
window.api?.onReload(reload);

window.api?.onMenu(async (cmd) => {
  if (cmd === 'toggle') return toggleMode();
  if (cmd === 'find') return openFind();
  if (cmd === 'findNext') return stepFind(1);
  if (cmd === 'findPrev') return stepFind(-1);
  if (cmd === 'new' && (await api.newFile())) return load('');
  if (cmd === 'open') {
    const text = await api.open();
    if (text != null) load(text);
  }
  if (cmd === 'save' || cmd === 'saveAs') {
    const text = editor.value; // snapshot: typing during the save dialog stays dirty
    if (await api.save(text, cmd === 'saveAs')) {
      saved = text;
      markDirty();
    }
  }
});
