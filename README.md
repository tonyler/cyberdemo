# The Cybernetics

A film of the brand in eight scenes, played as an old arcade machine would show it. One small scroll, swipe or arrow key plays one whole scene. Live at https://tonyler.github.io/cyberdemo/

- `web/` is the finished site. It is what the `gh-pages` branch serves.
- `main.blood` and `mesh.blood` build `web/index.html` and `web/film.bin` (the shard geometry).
- `web/film.js` plays the film in the browser with WebGL2.
- `prep/` prepares the artwork. `web/share.jpg` is a screenshot of the opening scene.
- The pixel font is Jersey 10 (`web/jersey10-OFL.txt`).

Build: `blood build -o build-film && ./build-film`

Preview: `python3 -m http.server -d web 8000`

Publish: `git subtree push --prefix web origin gh-pages`

Before you publish a change, raise both `?v=` numbers in `page.html` and build again. Otherwise returning visitors can get old and new files mixed.
