// macOS takes the Dock label, menu-bar name, Activity Monitor names and icon from the app bundle itself, so `npm start`
// would say "Electron" everywhere. Runs on postinstall and rebrands the dev copy of Electron the way
// @electron/packager does for real builds. (Electron Framework.framework keeps its name: it's internal and packager keeps it too.)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const { productName } = require('../package.json');
const electronDir = path.dirname(require.resolve('electron'));
const original = path.join(electronDir, 'dist', 'Electron.app');
const renamed = path.join(electronDir, 'dist', `${productName}.app`);

const setPlist = (bundle, entries) => {
  for (const [key, value] of Object.entries(entries)) {
    execFileSync('plutil', ['-replace', key, '-string', value, path.join(bundle, 'Contents', 'Info.plist')]);
  }
};
const rename = (dir, from, to) => fs.renameSync(path.join(dir, from), path.join(dir, to));

// Only a fresh Electron download still has Electron.app; once renamed there's nothing to do.
if (process.platform === 'darwin' && fs.existsSync(original)) {
  const frameworks = path.join(original, 'Contents', 'Frameworks');
  for (const suffix of [' Helper', ' Helper (Renderer)', ' Helper (Plugin)', ' Helper (GPU)']) {
    const from = `Electron${suffix}`;
    const to = `${productName}${suffix}`;
    if (!fs.existsSync(path.join(frameworks, `${from}.app`))) continue;
    setPlist(path.join(frameworks, `${from}.app`), { CFBundleName: to, CFBundleDisplayName: to, CFBundleExecutable: to });
    rename(path.join(frameworks, `${from}.app`, 'Contents', 'MacOS'), from, to);
    rename(frameworks, `${from}.app`, `${to}.app`);
  }

  setPlist(original, {
    CFBundleName: productName,
    CFBundleDisplayName: productName,
    CFBundleExecutable: productName,
    CFBundleIdentifier: 'com.mdeditor.app.dev', // distinct from the packaged app so macOS doesn't mix the two up
  });
  rename(path.join(original, 'Contents', 'MacOS'), 'Electron', productName);
  fs.copyFileSync(path.join(__dirname, '..', 'build', 'icon.icns'), path.join(original, 'Contents', 'Resources', 'electron.icns'));

  fs.rmSync(renamed, { recursive: true, force: true });
  fs.renameSync(original, renamed);
  // Editing the bundle breaks its signature; re-sign ad hoc so macOS still launches it.
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', renamed], { stdio: 'ignore' });
  fs.writeFileSync(path.join(electronDir, 'path.txt'), `${productName}.app/Contents/MacOS/${productName}`);
  execFileSync('touch', [renamed]); // nudge Launch Services to pick up the new name and icon
}
