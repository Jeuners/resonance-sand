#!/bin/sh
# Local dev server: ./serve.sh  ->  http://127.0.0.1:9871   (any static server works)
cd "$(dirname "$0")/site" && exec python3 -m http.server "${PORT:-9871}" --bind 127.0.0.1
