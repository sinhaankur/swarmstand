# Building Swarm for VS Code

`src/` holds the one source the canvas design, the standalone page and the extension share.

- `src/template.html`  markup and styles (atoms, molecules, organisms are labelled in the stylesheet)
- `src/logic.js`       the `Component` class: sample data, the shared clock, the simulation, every view's values
- `src/runtime.js`     the small renderer used outside the design canvas

Rebuild the extension's webview files, then package:

    node src/build-extension.js
    cd extension && npx @vscode/vsce package --no-dependencies --skip-license --allow-missing-repository

To debug in VS Code: open `extension/` and press F5 (Run Extension).
Before publishing to the Marketplace, change `publisher` in `extension/package.json` to your own publisher id and add a LICENSE.
