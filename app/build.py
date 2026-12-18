#!/usr/bin/env python3
"""把 src/ 合并成单文件 dist/index.html。

- 图片素材内联成 data URL：单文件、离线可用，APK 直接打包同一份
- 注入公开配置 SUPABASE_URL / SUPABASE_ANON_KEY / APP_VERSION（来自环境变量，仓库里不出现任何密钥）
  anon key 是公开的客户端钥匙；DeepSeek、邮箱授权码、service_role 只在服务端
"""
import base64
import json
import os
import shutil

from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
ASSETS = ROOT / 'assets'
OUT = ROOT / 'dist' / 'index.html'
ORDER = [
    'head.html', 'body.html',
    'js/00_backend.js', 'js/01_core.js', 'js/02_markdown.js', 'js/03_ui.js', 'js/04_chat.js',
    'js/05_mock.js', 'js/07_docs.js', 'js/08_auth.js', 'js/06_boot.js',
]


def data_url(stem: str) -> str:
    """优先用 WebP（体积小得多），没有就退回 PNG"""
    for ext, mime in (('.webp', 'image/webp'), ('.png', 'image/png')):
        p = ASSETS / (stem + ext)
        if p.exists():
            return f'data:{mime};base64,' + base64.b64encode(p.read_bytes()).decode()
    raise SystemExit(f'缺少素材：{stem}.webp / {stem}.png')


def audio_url(stem: str) -> str:
    """音效素材内联成 data URL；没有就返回空串（前端会安静地跳过）"""
    for ext, mime in (('.mp3', 'audio/mpeg'), ('.m4a', 'audio/mp4'), ('.wav', 'audio/wav')):
        p = ASSETS / (stem + ext)
        if p.exists():
            return f'data:{mime};base64,' + base64.b64encode(p.read_bytes()).decode()
    return ''


def main() -> None:
    ver = os.environ.get('APP_VERSION') or '1.3.0-dev'
    cfg = json.dumps({
        'supabaseUrl': os.environ.get('SUPABASE_URL', ''),
        'supabaseAnonKey': os.environ.get('SUPABASE_ANON_KEY', ''),
        'version': ver,
    }, ensure_ascii=False)
    rep = {
        '__LOGO_COLOR__': data_url('logo-color'),
        '__DS_BLACK__': data_url('ds-black'),
        '__DS_WHITE__': data_url('ds-white'),
        '__DS_ICON_LIGHT__': data_url('ds-icon-light'),
        '__DS_ICON_DARK__': data_url('ds-icon-dark'),
        '__APP_CONFIG__': cfg,
        '__SFX_SEND__': audio_url('sfx-send'),
    }
    html = ''.join((SRC / f).read_text(encoding='utf-8') for f in ORDER)
    for k, v in rep.items():
        html = html.replace(k, v)
    left = [k for k in rep if k in html]
    if left:
        raise SystemExit('还有没替换的占位符：' + ', '.join(left))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding='utf-8')
    # 第三方资源（KaTeX 公式渲染，按需懒加载）原样拷到 dist/vendor/，随站点一起发布
    vendor = ROOT / 'vendor'
    if vendor.is_dir():
        shutil.copytree(vendor, OUT.parent / 'vendor', dirs_exist_ok=True)
    print(f'built {OUT} {len(html.encode())} bytes, version {ver}')


if __name__ == '__main__':
    main()
