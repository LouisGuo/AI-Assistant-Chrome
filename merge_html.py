#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import os
import re
import json
import shutil
import base64
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
BUILD_DIR = ROOT_DIR / "extension" / "build" / "chrome-mv3-prod"
SITE_DIR = ROOT_DIR / "site"
EXT_BUILD_DIR = SITE_DIR / "extension-build"

CONTENT_SCRIPT_JS_PATTERN = re.compile(r"ai-assistant\.[a-f0-9]+\.js")
CONTENT_SCRIPT_CSS_PATTERN = re.compile(r"ai-assistant\.[a-f0-9]+\.css")
SECURE_JS_PATTERN = re.compile(r"secure\.[a-f0-9]+\.js")
SCRIPT_LOADER_JS_PATTERN = re.compile(r"script-loader\.[a-f0-9]+\.js")


def get_image_mime_type(file_path):
    ext = os.path.splitext(file_path)[1].lower()
    mime_types = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
        ".ico": "image/x-icon",
    }
    return mime_types.get(ext, "image/png")


def image_to_base64(file_path):
    try:
        with open(file_path, "rb") as f:
            image_data = f.read()
        mime_type = get_image_mime_type(file_path)
        base64_data = base64.b64encode(image_data).decode("utf-8")
        return f"data:{mime_type};base64,{base64_data}"
    except Exception as e:
        print(f"  WARNING: cannot read image {file_path}: {e}")
        return None


def sync_build_files():
    """Clear extension-build dir and copy needed files from the prod build."""
    print("\n=== Step 1: Sync build files ===")

    if not BUILD_DIR.exists():
        print(f"ERROR: build dir not found: {BUILD_DIR}")
        print("  Run `cd extension && npm run build` first.")
        exit(1)

    manifest_path = BUILD_DIR / "manifest.json"
    if not manifest_path.exists():
        print(f"ERROR: manifest.json not found in {BUILD_DIR}")
        exit(1)

    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    needed_files = set()

    for cs in manifest.get("content_scripts", []):
        for js in cs.get("js", []):
            needed_files.add(js)
        for css in cs.get("css", []):
            needed_files.add(css)

    for war in manifest.get("web_accessible_resources", []):
        for res in war.get("resources", []):
            needed_files.add(res)

    if EXT_BUILD_DIR.exists():
        shutil.rmtree(EXT_BUILD_DIR)
        print(f"  Cleared: {EXT_BUILD_DIR}")
    EXT_BUILD_DIR.mkdir(parents=True)
    print(f"  Created: {EXT_BUILD_DIR}")

    copied = []
    for fname in sorted(needed_files):
        src = BUILD_DIR / fname
        if not src.exists():
            print(f"  SKIP (not found): {fname}")
            continue
        dst = EXT_BUILD_DIR / fname
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        copied.append(fname)
        print(f"  Copied: {fname}")

    print(f"  Total: {len(copied)} files synced")
    return manifest


def find_content_script_names(manifest):
    """Extract the hashed filenames from manifest for ai-assistant content script."""
    js_name = None
    css_name = None
    for cs in manifest.get("content_scripts", []):
        for js in cs.get("js", []):
            if CONTENT_SCRIPT_JS_PATTERN.match(js):
                js_name = js
        for css in cs.get("css", []):
            if CONTENT_SCRIPT_CSS_PATTERN.match(css):
                css_name = css
    return js_name, css_name


def update_index_html(manifest):
    """Update index.html with the latest hashed filenames from the build."""
    print("\n=== Step 2: Update index.html references ===")

    js_name, css_name = find_content_script_names(manifest)
    if not js_name:
        print("  ERROR: ai-assistant JS not found in manifest")
        exit(1)

    index_path = SITE_DIR / "index.html"
    with open(index_path, "r", encoding="utf-8") as f:
        html = f.read()

    html = re.sub(
        r'<script src="extension-build/ai-assistant\.[a-f0-9]+\.js"></script>',
        f'<script src="extension-build/{js_name}"></script>',
        html,
    )

    if css_name:
        existing = re.search(
            r'<link[^>]*href="extension-build/ai-assistant\.[a-f0-9]+\.css"[^>]*>',
            html,
        )
        if existing:
            html = html.replace(
                existing.group(0),
                f'<link rel="stylesheet" href="extension-build/{css_name}">',
            )
        else:
            head_close = html.find("</head>")
            if head_close != -1:
                html = (
                    html[:head_close]
                    + f'    <link rel="stylesheet" href="extension-build/{css_name}">\n'
                    + html[head_close:]
                )
                print(f"  Inserted CSS link: extension-build/{css_name}")

    with open(index_path, "w", encoding="utf-8") as f:
        f.write(html)

    print(f"  Updated JS ref: extension-build/{js_name}")
    if css_name:
        print(f"  Updated CSS ref: extension-build/{css_name}")


def generate_index_dist(manifest):
    """Generate a fully self-contained index_dist.html with all resources inlined."""
    print("\n=== Step 3: Generate index_dist.html ===")

    js_name, css_name = find_content_script_names(manifest)
    if not js_name:
        print("  ERROR: ai-assistant JS not found in manifest")
        exit(1)

    index_path = SITE_DIR / "index.html"
    with open(index_path, "r", encoding="utf-8") as f:
        html = f.read()

    # --- Inline local images FIRST (before JS inlining pollutes <img matches) ---
    def replace_local_img(match):
        img_tag = match.group(0)
        img_src_match = re.search(r'src="([^"]+)"', img_tag)
        if not img_src_match:
            return img_tag
        img_src = img_src_match.group(1)
        if img_src.startswith("data:") or img_src.startswith("http://") or img_src.startswith("https://"):
            return img_tag

        img_full = SITE_DIR / img_src
        if not img_full.exists():
            img_full = ROOT_DIR / img_src.replace("../", "")
        if not img_full.exists():
            print(f"  SKIP image (not found): {img_src}")
            return img_tag

        b64 = image_to_base64(str(img_full))
        if b64:
            print(f"  Inlined image: {img_src}")
            return re.sub(r'src="[^"]+"', f'src="{b64}"', img_tag)
        return img_tag

    html = re.sub(r"<img[^>]+>", replace_local_img, html)

    def safe_inline_js(js_content):
        """Escape </script> sequences so inlined JS doesn't break HTML parsing."""
        return js_content.replace("</script>", r"<\/script>")

    # --- Inline chrome-api-mock.js ---
    mock_path = SITE_DIR / "chrome-api-mock.js"
    if mock_path.exists():
        with open(mock_path, "r", encoding="utf-8") as f:
            mock_js = f.read()
        html = html.replace(
            '<script src="chrome-api-mock.js"></script>',
            f"<script>\n{safe_inline_js(mock_js)}\n</script>",
        )
        print(f"  Inlined: chrome-api-mock.js ({len(mock_js)} chars)")

    # --- Inline extension-build/ JS files ---
    def replace_ext_js(match):
        src = match.group(1)
        if not src.startswith("extension-build/"):
            return match.group(0)
        fname = src.replace("extension-build/", "")
        fpath = EXT_BUILD_DIR / fname
        if not fpath.exists():
            print(f"  SKIP JS inline (not found): {src}")
            return match.group(0)
        with open(fpath, "r", encoding="utf-8") as f:
            js_content = f.read()
        print(f"  Inlined JS: {src} ({len(js_content)} chars)")
        return f"<script>\n{safe_inline_js(js_content)}\n</script>"

    html = re.sub(
        r'<script[^>]*src="([^"]+)"[^>]*></script>',
        replace_ext_js,
        html,
    )

    # --- Inline extension-build/ CSS link tags ---
    def replace_ext_css(match):
        full_tag = match.group(0)
        href_match = re.search(r'href="([^"]+)"', full_tag)
        if not href_match:
            return full_tag
        src = href_match.group(1)
        if not src.startswith("extension-build/"):
            return full_tag
        fname = src.replace("extension-build/", "")
        fpath = EXT_BUILD_DIR / fname
        if not fpath.exists():
            print(f"  SKIP CSS inline (not found): {src}")
            return full_tag
        with open(fpath, "r", encoding="utf-8") as f:
            css_content = f.read()
        print(f"  Inlined CSS: {src} ({len(css_content)} chars)")
        return f"<style>\n{css_content}\n</style>"

    html = re.sub(
        r'<link[^>]*href="([^"]+\.css)"[^>]*>',
        replace_ext_css,
        html,
    )

    # --- Inline external CDN CSS (font-awesome) ---
    def inline_cdn_css(match):
        full_tag = match.group(0)
        href_match = re.search(r'href="([^"]+)"', full_tag)
        if not href_match:
            return full_tag
        href = href_match.group(1)
        if "font-awesome" not in href:
            return full_tag
        try:
            import urllib.request

            resp = urllib.request.urlopen(href, timeout=10)
            css_text = resp.read().decode("utf-8")

            # Rewrite relative font-face URLs to absolute CDN URLs
            css_base = href.rsplit("/", 1)[0] + "/"
            css_text = re.sub(
                r"url\(\s*['\"]?\.\./([^'\"\)]+)['\"]?\s*\)",
                lambda m: f"url({css_base.rsplit('/', 2)[0]}/{m.group(1)})",
                css_text,
            )

            print(f"  Inlined CDN CSS: {href} ({len(css_text)} chars)")
            return f"<style>\n{css_text}\n</style>"
        except Exception as e:
            print(f"  SKIP CDN CSS inline (fetch failed): {href}: {e}")
            return full_tag

    html = re.sub(
        r'<link[^>]*href="(https?://[^"]+\.css)"[^>]*>',
        inline_cdn_css,
        html,
    )

    dist_path = SITE_DIR / "index_dist.html"
    with open(dist_path, "w", encoding="utf-8") as f:
        f.write(html)

    size_kb = os.path.getsize(dist_path) / 1024
    size_mb = size_kb / 1024
    if size_mb >= 1:
        print(f"\n  Output: {dist_path} ({size_mb:.2f} MB)")
    else:
        print(f"\n  Output: {dist_path} ({size_kb:.2f} KB)")


if __name__ == "__main__":
    print("Prompt Monkey — site build script")

    manifest = sync_build_files()
    update_index_html(manifest)
    generate_index_dist(manifest)

    print("\nDone!")
