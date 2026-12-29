# The blog page

One post of https://cosmos.network/blog at a time: its picture stands on the film's floor as a sheet of shards, with a short headline. One scroll, swipe or arrow key brings the next post. A click opens the original there. Article texts are not copied, and a field that the source does not have stays empty.

- `main.blood` reads the public page into `../web/blog/posts.json`, and writes `../web/blog/index.html` with all posts from `page.html`.
- `../mesh.blood` cuts the sheet of shards, `../web/blog/shards.bin`.
- `art.py` makes the small grey copies of the pictures in `../web/blog/art/`.
- `../web/blog/blog.js` and `blog.css` are hand-written: Blood 0.0.22 has no browser drawing, clicks or animation.

Build the page from the saved list: `./build.sh`. Test: `blood test`.

Make a new list:

```
curl -fsS https://cosmos.network/blog -o /tmp/page.html
./build/feed /tmp/page.html ../web/blog/posts.json new.json "$(date -u +%FT%TZ)"   # prints "same 68" or "changed 69"
```

It stops with a reason, and writes nothing, when the page has no posts, far fewer posts than the last list, or an entry it does not understand. A scheduled job outside this repository runs it a few times a day and publishes `posts.json`, `index.html` and `art/` only, and only when the posts changed.

Raise `?v=` in `page.html` when `blog.css`, `blog.js` or `shards.bin` change.
