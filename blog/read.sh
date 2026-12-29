#!/usr/bin/env bash
# Reads the texts of the posts from their pages on cosmos.network into articles/. Usage: blog/read.sh FEED [all]
# Every run asks for the posts that have no text yet, the eight newest, and four of the older ones in turn, so that a
# later correction arrives here too; "all" asks for every post. A text that cannot be read keeps its last version, and
# is named on a line "failed: ...". Only a changed text changes its file.
set -uo pipefail
cd "$(dirname "$0")"
feed=$1; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mapfile -t slugs < <(python3 -c 'import json; print(*(p["slug"] for p in json.load(open("../web/blog/posts.json"))["posts"]), sep="\n")')
n=${#slugs[@]}; turn=$(($(date +%s) / 21600 * 4))
mkdir -p articles
for i in "${!slugs[@]}"; do
  slug=${slugs[$i]}; [[ $slug =~ ^[A-Za-z0-9-]+$ ]] || { echo "failed: a post has an unusable name"; continue; }
  if [ "${2:-}" != all ] && [ $i -ge 8 ] && [ -f "articles/$slug.html" ] && [ $(((i - 8 - turn % (n - 8) + n - 8) % (n - 8))) -ge 4 ]; then continue; fi
  url=https://cosmos.network/blog/$slug; sleep .4
  if ! curl -fsSL --proto =https --proto-redir =https --retry 2 --retry-delay 3 --max-time 40 --max-filesize 20000000 -A 'Mozilla/5.0 (compatible; blog-list/1.0)' "$url" -o "$tmp/page" 2>"$tmp/err" \
    || ! timeout 30 "$feed" article "$tmp/page" "$url" "$tmp/text" 2>"$tmp/err"; then echo "failed: $slug: $(tail -1 "$tmp/err")"; continue; fi
  if [ -f "articles/$slug.html" ]; then
    # Much less text than before is a sign that the page changed, not the post.
    [ $(($(wc -c < "$tmp/text") * 2)) -ge "$(wc -c < "articles/$slug.html")" ] || { echo "failed: $slug: more than half of its text is gone"; continue; }
    cmp -s "$tmp/text" "articles/$slug.html" && continue
  fi
  cp "$tmp/text" "articles/$slug.html"; echo "read: $slug"
done
