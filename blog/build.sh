#!/usr/bin/env bash
# Builds the blog page into ../web/blog from posts.json and page.html. Usage: ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
mkdir -p build
blood build -o build/feed
./build/feed page ../web/blog/posts.json page.html ../web/blog/index.html
python3 art.py ../web/blog
