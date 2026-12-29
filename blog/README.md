# The blog

The posts of https://cosmos.network/blog on our own pages, in the blog's order. `/blog/` is an ordinary scrolling page: the newest post opens it with its picture on the film's floor, the others follow in rows of cards. Every post has its own page, `/blog/<name>/`, with the full text and the link to the original at the very end. Categories, tags, authors and reading times are not shown.

- `main.blood` reads the blog's public page into `../web/blog/posts.json`, and writes `../web/blog/index.html` from `page.html` and `../web/blog/<name>/index.html` from `article.html`.
- `article.blood` takes the text out of a post's page. Only the tags it knows pass, without their attributes, and only links to http, https and mail addresses. Links to other posts open them here. Videos inside a post lead to the original, and a post's own lines about its author are left there.
- `read.sh` fetches the posts' pages and keeps their texts in `articles/`. A post whose text could not be read opens the original.
- `../mesh.blood` cuts the sheet of shards, `../web/blog/shards.bin`.
- `art.py` makes the grey pictures: `art/` for the sheet, `card/` for the cards, `pics/` for those inside the posts.
- `../web/blog/blog.js` and `blog.css` are hand-written: Blood 0.0.22 has no browser drawing, clicks or animation.

Build everything from the saved list and texts: `./build.sh`. Test: `blood test`.

Read the blog again:

```
curl -fsS https://cosmos.network/blog -o /tmp/page.html
./build/feed /tmp/page.html ../web/blog/posts.json new.json "$(date -u +%FT%TZ)"   # prints "same 68" or "changed 69"
./read.sh "$PWD/build/feed"        # missing, newest and a few older texts; "all" as second word reads every one
```

Both stop with a reason and keep the last version when a page is empty, much shorter than before, or not understood. A scheduled job outside this repository runs them a few times a day and publishes only the blog's list, texts, pages and pictures, and only when something changed.

Raise `?v=` in `page.html` and `article.html` when `blog.css`, `blog.js` or `shards.bin` change.
