#!/bin/bash
# 构建单文件网页：src/ + assets/ → dist/index.html
# 用法：SUPABASE_URL=... SUPABASE_ANON_KEY=... [APP_VERSION=...] ./build.sh
set -e
cd "$(dirname "$0")"
python3 build.py
