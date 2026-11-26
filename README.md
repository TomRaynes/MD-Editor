<p align="center">
  <img src="build/icon.png" width="128" alt="MD Editor icon">
</p>

<h1 align="center">MD Editor</h1>

<p align="center">
  A clean, minimal Markdown editor for macOS with built-in Mermaid diagram rendering.
</p>

<p align="center">
  <img src="docs/preview.png" width="820" alt="MD Editor previewing a document with a rendered Mermaid class diagram">
</p>

## Features

- **Edit and Preview views.** Switch between the plain-text editor and the rendered document with <kbd>⌘E</kbd>.
- **Mermaid diagrams.** Fenced `mermaid` blocks render as diagrams: class diagrams, flowcharts, sequence diagrams and every other Mermaid type.
- **Live reload.** Changes saved by another app appear immediately. You're always asked before unsaved edits are replaced.
- **Find.** <kbd>⌘F</kbd> searches whichever view is open and highlights every match.
- **Feels at home on the Mac.** Light and dark mode, native menus, and it can be the default app for `.md` files.
- **Safe rendering.** HTML inside documents is sanitised and links open in your browser.

## Mermaid diagrams

Write a fenced code block with the `mermaid` language. It's drawn as a diagram in Preview:

````markdown
```mermaid
classDiagram
    class Animal {
        +String name
        +makeSound() void
    }
    Animal <|-- Dog
    Animal <|-- Cat
```
````

Diagrams with errors show Mermaid's message in place of the diagram, so mistakes are easy to spot.

## Find

<p align="center">
  <img src="docs/find.png" width="820" alt="Searching for 'animal' in the Edit view, with every match highlighted">
</p>

Every match is highlighted and the current one is marked in orange. Press <kbd>Enter</kbd> / <kbd>⇧Enter</kbd> or <kbd>⌘G</kbd> / <kbd>⇧⌘G</kbd> to move between matches.

## Installation

Requires macOS and [Node.js](https://nodejs.org) 22.12 or later.

```sh
git clone git@github.com:TomRaynes/MD-Editor.git
cd MD-Editor
npm install
npm run install-app
```

`install-app` builds **MD Editor.app**, installs it in `/Applications` (or `~/Applications` without admin rights) and makes it the default app for Markdown files. Run it again to update the installed copy.

> The app isn't code-signed. If you copy it to another Mac, Gatekeeper may block the first launch: right-click the app and choose **Open**.

## Keyboard shortcuts

| Action                 | Shortcut                                      |
| ---------------------- | --------------------------------------------- |
| Toggle Edit / Preview  | <kbd>⌘E</kbd>                                 |
| Find                   | <kbd>⌘F</kbd>                                 |
| Next / previous match  | <kbd>⌘G</kbd> / <kbd>⇧⌘G</kbd>                |
| Close find             | <kbd>Esc</kbd>                                |
| New / Open             | <kbd>⌘N</kbd> / <kbd>⌘O</kbd>                 |
| Save / Save As         | <kbd>⌘S</kbd> / <kbd>⇧⌘S</kbd>                |

Files open in Preview, unless they're empty, in which case they open in Edit.

## Development

| Command               | Description                                                     |
| --------------------- | --------------------------------------------------------------- |
| `npm start`           | Run the app from source                                         |
| `npm test`            | Run the rendering, search and live-reload tests                 |
| `npm run package`     | Build `dist/MD Editor-darwin-<arch>/MD Editor.app`              |
| `npm run install-app` | Build, install and set as the default app for `.md` files       |
| `npm run icon`        | Regenerate `build/icon.png` and `build/icon.icns` from `build/icon.svg` |

```
main.js        Main process: window, menus, file handling, live reload
preload.js     Minimal bridge between the main process and the page
renderer.js    Editor, Markdown and Mermaid rendering, view switching, search
index.html     App markup
style.css      Styles for light and dark mode
build/         App icon and macOS file-type registration
scripts/       Install, packaging and icon helpers
test/          Electron-based tests
```

Built with [Electron](https://www.electronjs.org), [marked](https://marked.js.org), [Mermaid](https://mermaid.js.org) and [DOMPurify](https://github.com/cure53/DOMPurify).
