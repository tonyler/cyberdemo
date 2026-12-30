# The Cybernetics

A film of the brand in five scenes that runs as a loop, shown as a retro synthwave tech demo in white, grey and black. Only the six networks carry colour (set at the top of `web/film.css`). One small scroll, swipe or arrow key plays one whole scene, and the last one leads back into the first. Live at https://tonyler.github.io/cyberdemo/

- `web/` is the finished site. It is what the `gh-pages` branch serves.
- `main.blood` and `mesh.blood` build `web/index.html`, `web/film.bin` (the shard geometry) and `web/blog/shards.bin` (the sheet of shards that carries a blog post's picture).
- `web/film.js` plays the film in the browser with WebGL2.
- In "We build", `web/film.js` sets the first line beside "WE". All words are in `page.html`.
- `web/sound.js` plays the dark synthwave soundtrack live. It is on at every visit and starts by itself where the browser allows it, else with the first click, tap or key press anywhere. The button turns it off for that visit.
- `prep/` prepares the artwork. `web/share.jpg` is a screenshot of the opening scene.
- The film uses the dashboard's fonts: Cybernetics, drawn from the logo by `dashboard/font/make.py`, and Quicksand (`web/dashboard/quicksand-OFL.txt`). `prep/art.py` draws "WE BUILD" with a heavier cut of the same lettering.
- `dashboard/` is the Blood source of the validator dashboard. Its finished files are in `web/dashboard/`, live at https://tonyler.github.io/cyberdemo/dashboard/. See `dashboard/README.md`.
- `stake/` makes the stake page, `web/stake/`, live at https://tonyler.github.io/cyberdemo/stake/. `stake/emblem.blood` builds the six networks' emblems out of shards and `stake/earn.blood` works out what a stake earns; both run in the browser as `web/stake/stake.wasm`. `web/stake/emblem.js` shows the emblem, `web/stake/stake.js` is the form. Fonts and header come from `web/film.css`. Build: `stake/build.sh`, after the dashboard. Its `?v=` numbers are in `stake/page.html` and `web/stake/stake.js`.
- `blog/` makes the blog page, `web/blog/`, live at https://tonyler.github.io/cyberdemo/blog/. See `blog/README.md`.

Build: `blood build -o build-film && ./build-film`

Preview: `python3 -m http.server -d web 8000`

Publish: `git subtree push --prefix web origin gh-pages`

Before you publish a change, raise the `?v=` numbers in `page.html` (`head.webp` takes the number of `film.js`, so it is downloaded once) and build again. Otherwise returning visitors can get old and new files mixed.
