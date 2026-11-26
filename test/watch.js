// Run with `npm test`: opens a file the way Finder does, changes it from "another app", and checks the window updates live
// and that images are found relative to the document.
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

require('../main.js');

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'md-editor-')), 'live.md');
fs.writeFileSync(file, '# One\n');
app.emit('open-file', { preventDefault() {} }, file);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.on('browser-window-created', (_, win) => win.once('show', async () => {
  const state = () => win.webContents.executeJavaScript(
    "preview.querySelector('h1')?.textContent + (editor.hidden ? '' : '(edit view)') + (document.title.includes('•') ? '(dirty)' : '')");
  const seen = [await state()];

  fs.writeFileSync(file, '# Two\n'); // editor that saves in place
  await wait(1000);
  seen.push(await state());

  fs.writeFileSync(`${file}.tmp`, '# Three\n'); // editor that saves by swapping in a new file
  fs.renameSync(`${file}.tmp`, file);
  await wait(1000);
  seen.push(await state());

  // With unsaved edits, the app must ask first: "Keep My Changes" leaves them alone, "Reload" replaces them.
  const { dialog } = require('electron');
  const typeX = "editor.value += 'x'; editor.dispatchEvent(new Event('input')); 0";
  const editorText = () => win.webContents.executeJavaScript('editor.value');
  await win.webContents.executeJavaScript(typeX);
  await wait(200);
  dialog.showMessageBox = async () => ({ response: 1 }); // Keep My Changes
  fs.writeFileSync(file, '# Four\n');
  await wait(1000);
  seen.push((await editorText()) === '# Three\nx' ? 'kept' : 'clobbered');
  dialog.showMessageBox = async () => ({ response: 0 }); // Reload
  fs.writeFileSync(file, '# Five\n');
  await wait(1000);
  seen.push((await editorText()) === '# Five\n' ? 'reloaded' : 'not-reloaded');

  // A relative image path resolves next to the document, not next to the app.
  fs.mkdirSync(path.join(path.dirname(file), 'img'));
  fs.writeFileSync(path.join(path.dirname(file), 'img', 'pic.gif'),
    Buffer.from('R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64'));
  fs.writeFileSync(file, '# Six\n\n![pic](img/pic.gif)\n');
  await wait(1000);
  seen.push((await win.webContents.executeJavaScript("preview.querySelector('img')?.naturalWidth")) === 1 ? 'image' : 'no-image');

  const ok = seen.join() === 'One,Two,Three,kept,reloaded,image' && !win.getTitle().includes('•');
  console.log('live reload:', seen.join(), ok ? 'PASS' : 'FAIL');
  app.exit(ok ? 0 : 1);
}));
