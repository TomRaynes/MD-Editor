#!/bin/sh
# `npm run install-app`: build MD Editor.app, install it in /Applications (or ~/Applications if that isn't
# writable without admin rights) and make it the default app for Markdown (.md / .markdown) files.
set -e
cd "$(dirname "$0")/.."

BUNDLE_ID=com.mdeditor.app
MD_TYPE=net.daringfireball.markdown
LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

npm run package
built=$(ls -d dist/MD\ Editor-darwin-*/MD\ Editor.app | head -1)

if [ -w /Applications ]; then dest=/Applications; else dest="$HOME/Applications"; mkdir -p "$dest"; fi
target="$dest/MD Editor.app"

# Quit a running copy normally, so it can still ask about unsaved changes.
osascript -e "if application id \"$BUNDLE_ID\" is running then tell application id \"$BUNDLE_ID\" to quit" 2>/dev/null || true
i=0
while pgrep -f "$target/Contents/MacOS/" >/dev/null; do
  i=$((i + 1))
  if [ $i -gt 60 ]; then echo "MD Editor is still running; quit it and run this again." >&2; exit 1; fi
  sleep 1
done

rm -rf "$target"
# Move rather than copy: a second copy with the same bundle ID could end up as the one that opens .md files.
mv "$built" "$target"
"$LSREGISTER" -u "$PWD/$built" 2>/dev/null || true
# Remove a copy left in ~/Applications by an earlier install without admin rights, for the same reason.
old="$HOME/Applications/MD Editor.app"
if [ "$dest" = /Applications ] && [ -d "$old" ]; then
  "$LSREGISTER" -u "$old" 2>/dev/null || true
  rm -rf "$old"
  echo "Removed the older copy in ~/Applications."
fi
"$LSREGISTER" -f "$target"

osascript -l JavaScript -e "ObjC.import('CoreServices'); \$.LSSetDefaultRoleHandlerForContentType(\$('$MD_TYPE'), 0xFFFFFFFF, \$('$BUNDLE_ID'))" >/dev/null
# macOS saves the new default asynchronously, so give it a few seconds to show up.
for _ in 1 2 3 4 5 6 7 8 9 10; do
  handler=$(osascript -l JavaScript -e "ObjC.import('CoreServices'); ObjC.castRefToObject(\$.LSCopyDefaultRoleHandlerForContentType(\$('$MD_TYPE'), 0xFFFFFFFF)).js")
  [ "$handler" = "$BUNDLE_ID" ] && break
  sleep 1
done

echo "Installed: $target"
if [ "$handler" = "$BUNDLE_ID" ]; then
  echo "Markdown files now open with MD Editor."
else
  echo "Could not set MD Editor as the default for Markdown files (current: $handler)." >&2
  echo "Set it by hand: Finder > select a .md file > Get Info > Open with: MD Editor > Change All…" >&2
  exit 1
fi
