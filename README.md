# The Cybernetics

A film of the brand in six scenes, shown as a retro synthwave tech demo in white, grey and black. Only the six networks carry colour (set at the top of `web/film.css`). One small scroll, swipe or arrow key plays one whole scene. Live at https://tonyler.github.io/cyberdemo/

- `web/` is the finished site. It is what the `gh-pages` branch serves.
- `main.blood` and `mesh.blood` build `web/index.html` and `web/film.bin` (the shard geometry).
- `web/film.js` plays the film in the browser with WebGL2.
- In "We build", the first line sits beside "WE" and the offer to Cosmos builders is painted on the floor. Its words are in `page.html` (read aloud) and in `LINES` in `web/film.js` (painted): change both.
- `web/sound.js` plays the dark synthwave soundtrack live. It is on at every visit and starts by itself where the browser allows it, else with the first click, tap or key press anywhere. The button turns it off for that visit.
- `prep/` prepares the artwork. `web/share.jpg` is a screenshot of the opening scene.
- The film uses the dashboard's fonts: Cybernetics, drawn from the logo by `dashboard/font/make.py`, and Quicksand (`web/dashboard/quicksand-OFL.txt`). `prep/art.py` draws "WE BUILD" with a heavier cut of the same lettering.
- `dashboard/` is the Blood source of the validator dashboard. Its finished files are in `web/dashboard/`, live at https://tonyler.github.io/cyberdemo/dashboard/. See `dashboard/README.md`.
- `blog/` is the Blood program that makes `web/dashboard/blog.json`, the list of posts in the dashboard's Blog tab, from the public page https://cosmos.network/blog.

Build: `blood build -o build-film && ./build-film`

Preview: `python3 -m http.server -d web 8000`

Publish: `git subtree push --prefix web origin gh-pages`

Before you publish a change, raise both `?v=` numbers in `page.html` and build again. Otherwise returning visitors can get old and new files mixed.
