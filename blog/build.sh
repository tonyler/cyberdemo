#!/usr/bin/env bash
# Builds the blog into ../web/blog from posts.json, the saved texts and the two templates. Usage: ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
mkdir -p build
blood build -o build/feed
./build/feed pages ../web/blog/posts.json . articles ../web/blog
python3 art.py ../web/blog articles
