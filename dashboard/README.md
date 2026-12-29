# The Cybernetics dashboard, in Blood

A pixel-screen dashboard for The Cybernetics validator on six Cosmos networks: total staked, rewards, transactions, inflows, uptime and staking.

## Build

```
./build.sh          # builds ../web/dashboard from the saved numbers (downloads them the first time)
./build.sh fresh    # downloads the newest numbers first
blood check && blood test
python3 -m http.server 8795 --bind 127.0.0.1 --directory ../web   # then open /dashboard/
```

`../web/dashboard/` is the finished page, live at https://tonyler.github.io/cyberdemo/dashboard/. Its CSS and JavaScript files are edited there directly. The build needs Blood 0.0.22 and, for the browser module, LLVM's `wasm-ld`. Set `BLOOD_WASM_LD` to its path if it is somewhere else than `~/.local/wasm-tools/wasm-ld.sh`.

Before you publish a change, raise every `?v=` number in `page.html` and in `dash.js`, and build again. Otherwise returning visitors can get old and new files mixed.

## What does what

- `crunch.blood`: works out 90 days of stake, inflows and rewards for each network. The same code runs during the build and, as WebAssembly, in the visitor's browser.
- `main.blood`: writes `index.html` with the last built numbers, and `last.json`, which is used when live data fails.
- `page.html`: the page template.
- `screen.js`: draws the pixel screen (WebGL 2, with a plain 2D fallback). `dash.js`: live data, controls and views. `wallet.js`: Keplr and Leap staking, unchanged from the first dashboard.
- `prep/compare.mjs`: compares the Blood numbers with the first dashboard's own code. Usage: `node prep/compare.mjs FOLDER`, where the folder has its `data.js`, `config.js` and `snapshot.json`.

## Live data

The page reads `https://tonyler.github.io/cybernetics-dashboard/data/snapshot.json` and checks it every 5 minutes, or 30 seconds after a failure. **That file is made by the first dashboard's repository. Keep that repository and its data job running.**

## The Blog tab

`../web/dashboard/blog.js` shows the list in `../web/dashboard/blog.json`: title, date, kind, summary and picture address of each post on https://cosmos.network/blog, newest first. Each entry opens the original there. Article texts are not copied, and a field that the source does not have stays empty.

The list is made by `../blog/main.blood`:

```
cd ../blog && blood build -o build/feed && blood test
curl -fsS https://cosmos.network/blog -o page.html
./build/feed page.html ../web/dashboard/blog.json new.json "$(date -u +%FT%TZ)"   # prints "same 68" or "changed 69"
```

It stops with a reason, and writes nothing, when the page has no posts, far fewer posts than the last list, or an entry it does not understand. A scheduled job outside this repository runs it a few times a day and publishes `blog.json` only, and only when the posts changed.

## Blood limits

Blood 0.0.22 has no browser drawing, clicks, network requests in the page or wallet access, so those parts are hand-written JavaScript.

Fonts: big numbers and the desktop menu use our own drawing of the logo lettering (`font/make.py` writes `cybernetics.woff2` and `cybernetics-bold.woff2`). Small text is Quicksand, SIL Open Font License (`quicksand-OFL.txt`).
