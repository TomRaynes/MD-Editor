// Run with `npm test`: renders example.md in a hidden window and checks the mermaid class diagram became an SVG.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false, preload: path.join(root, 'preload.js') } });
  await win.loadFile(path.join(root, 'index.html'));
  const md = fs.readFileSync(path.join(root, 'example.md'), 'utf8');
  const result = await win.webContents.executeJavaScript(`(async () => {
    editor.value = ${JSON.stringify(md)};
    const strays = [];  // mermaid's measuring nodes must not show on the page body
    const mo = new MutationObserver((ms) => ms.forEach((m) => strays.push(...m.addedNodes)));
    mo.observe(document.body, { childList: true });
    await toggleMode();
    mo.disconnect();
    return {
      shown: !preview.hidden && editor.hidden,
      heading: preview.querySelector('h1')?.textContent,
      classDiagram: !!preview.querySelector('.mermaid svg[aria-roledescription^="class"]'),
      strays: strays.filter((n) => n.nodeName !== 'svg').length,
      measureSvgHidden: (() => {
        const probe = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
        const hidden = getComputedStyle(probe).visibility === 'hidden';
        probe.remove();
        return hidden;
      })(),
      error: preview.querySelector('.mermaid-error')?.textContent ?? null,
    };
  })()`);
  // Opening a file: empty (or whitespace-only) -> edit, anything else -> preview, re-rendered if already previewing.
  result.openMode = await win.webContents.executeJavaScript(`(async () => {
    const mode = () => (editor.hidden ? 'preview' : 'edit');
    const seen = [];
    await load(' \\n'); seen.push(mode());
    await load('# One'); seen.push(mode(), preview.querySelector('h1')?.textContent);
    await load('# Two'); seen.push(mode(), preview.querySelector('h1')?.textContent);
    await load(''); seen.push(mode());
    // The new file's text must never be visible in the editor on its way to preview.
    let flashed = 0;
    const md = ${JSON.stringify(md)};
    const sampler = setInterval(() => { if (!editor.hidden && editor.value === md) flashed++; }, 1);
    await load(md);
    clearInterval(sampler);
    seen.push(flashed ? 'flashed' : 'no-flash');
    return seen.join(',');
  })()`);
  // Find: case-insensitive matches in the visible view, next/previous wrap around, closing clears highlights.
  result.find = await win.webContents.executeJavaScript(`(async () => {
    const seen = [];
    await load('# Alpha\\n\\nalpha beta ALPHA\\n');
    openFind();
    findInput.value = 'alpha';
    findInput.dispatchEvent(new Event('input'));
    seen.push(findCount.textContent, CSS.highlights.get('find').size);
    stepFind(1); seen.push(findCount.textContent);
    stepFind(-1); stepFind(-1); seen.push(findCount.textContent);
    await setMode(false);
    seen.push(findCount.textContent, marks.querySelectorAll('mark').length, marks.querySelector('.current').textContent, editor.selectionStart);
    stepFind(1); seen.push(editor.selectionStart);
    findInput.value = 'zzz';
    findInput.dispatchEvent(new Event('input'));
    seen.push(findCount.textContent);
    closeFind();
    seen.push(findBar.hidden, CSS.highlights.size, marks.childNodes.length);
    return seen.join('|');
  })()`);
  console.log(result);
  const ok = result.shown && result.heading === 'Example document' && result.classDiagram && !result.strays && result.measureSvgHidden && !result.error
    && result.openMode === 'edit,preview,One,preview,Two,edit,no-flash'
    && result.find === '1 of 3|3|2 of 3|3 of 3|1 of 3|3|Alpha|2|9|No results|true|0|0';
  console.log(ok ? 'PASS' : 'FAIL');
  app.exit(ok ? 0 : 1);
});
