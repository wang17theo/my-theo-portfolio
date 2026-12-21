#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
外部平台文章抓取导入工具
==========================
支持两种来源:
  1. RSS 订阅源(绝大多数博客/平台都有)—— 推荐,最稳定
  2. 单个网页 URL —— 尽力提取标题、摘要、日期

用法:
  # 从 RSS 导入
  python tools/import_articles.py --rss "https://example.com/feed.xml" --source "我的博客"

  # 从单个网页导入
  python tools/import_articles.py --url "https://example.com/post/1" --source "知乎"

  # 从文件里的多个 RSS 批量导入(每行一个地址)
  python tools/import_articles.py --feeds-file feeds.txt

导入后所有文章自动写入 data/articles.json,前端以统一风格渲染。

零第三方依赖:只用 Python 标准库(urllib / xml.etree / html.parser)。
"""

import argparse
import html
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_FILE = os.path.join(ROOT, "data", "articles.json")

USER_AGENT = "Mozilla/5.0 (compatible; PortfolioImporter/1.0)"


def fetch(url, timeout=15):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
    charset = resp.headers.get_content_charset() or "utf-8"
    try:
        return raw.decode(charset)
    except (UnicodeDecodeError, LookupError):
        return raw.decode("utf-8", errors="replace")


def strip_tags(text):
    """去掉 HTML 标签,压缩空白。"""
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def reading_time(text):
    """按中文字数估算阅读时长。"""
    n = len(text or "")
    minutes = max(1, round(n / 400))
    return f"{minutes} 分钟"


def parse_rss(xml_text, source):
    """解析 RSS 2.0 / Atom,返回文章条目列表。"""
    items = []
    root = ET.fromstring(xml_text)
    ns = {
        "content": "http://purl.org/rss/1.0/modules/content/",
        "dc": "http://purl.org/dc/elements/1.1/",
        "atom": "http://www.w3.org/2005/Atom",
    }

    nodes = root.findall(".//item") or root.findall(".//atom:entry", ns)
    for node in nodes:
        def text_of(*paths):
            for p in paths:
                found = node.find(p, ns)
                if found is not None and found.text:
                    return found.text.strip()
            return ""

        title = text_of("title", "atom:title")
        link = text_of("link", "atom:link")
        # Atom 的 link 常在属性里
        if not link:
            link_el = node.find("atom:link", ns)
            if link_el is not None:
                link = link_el.get("href", "")

        desc = text_of("description", "summary", "atom:summary", "content:encoded")
        excerpt = strip_tags(desc)[:160]

        raw_date = text_of("pubDate", "dc:date", "published", "atom:published", "updated")
        date_str = normalize_date(raw_date)

        if title:
            items.append({
                "id": "article-" + stable_id(title, link),
                "title": title,
                "date": date_str,
                "source": source or "订阅源",
                "sourceUrl": "",
                "excerpt": excerpt,
                "url": link,
                "tags": ["订阅导入"],
                "readingTime": reading_time(excerpt),
            })
    return items


def normalize_date(raw):
    if not raw:
        return datetime.now().strftime("%Y-%m-%d")
    raw = raw.strip()
    formats = [
        "%a, %d %b %Y %H:%M:%S %z",
        "%a, %d %b %Y %H:%M:%S %Z",
        "%Y-%m-%dT%H:%M:%S%z",
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%d",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(raw, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return raw[:10] if len(raw) >= 10 else datetime.now().strftime("%Y-%m-%d")


def stable_id(title, link):
    import hashlib
    key = (title + "|" + link).encode("utf-8")
    return hashlib.md5(key).hexdigest()[:10]


def parse_page(url, source):
    """尽力从网页提取标题与摘要(仅标准库,依赖常见 meta 标签)。"""
    text = fetch(url)
    title = ""
    m = re.search(r"<title[^>]*>(.*?)</title>", text, re.I | re.S)
    if m:
        title = strip_tags(m.group(1))

    excerpt = ""
    for pattern in [
        r'<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']',
        r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\'](.*?)["\']',
    ]:
        m = re.search(pattern, text, re.I | re.S)
        if m:
            excerpt = strip_tags(m.group(1))
            break

    if not excerpt:
        paragraphs = re.findall(r"<p[^>]*>(.*?)</p>", text, re.I | re.S)
        excerpt = strip_tags(" ".join(paragraphs[:2]))[:160]

    return [{
        "id": "article-" + stable_id(title, url),
        "title": title or url,
        "date": datetime.now().strftime("%Y-%m-%d"),
        "source": source or urlparse_host(url),
        "sourceUrl": url,
        "excerpt": excerpt,
        "url": url,
        "tags": ["网页导入"],
        "readingTime": reading_time(excerpt),
    }]


def urlparse_host(url):
    m = re.match(r"https?://([^/]+)", url)
    return m.group(1) if m else "网页"


def load_existing():
    if not os.path.exists(DATA_FILE):
        return []
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def save(data):
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def main():
    ap = argparse.ArgumentParser(description="抓取外部文章导入作品集")
    ap.add_argument("--rss", help="RSS 订阅源地址")
    ap.add_argument("--url", help="单个网页地址")
    ap.add_argument("--feeds-file", help="每行一个 RSS 地址的文本文件")
    ap.add_argument("--source", default="", help="来源名称,如'我的博客'")
    args = ap.parse_args()

    if not (args.rss or args.url or args.feeds_file):
        ap.print_help()
        sys.exit(1)

    collected = []

    if args.rss:
        collected += parse_rss(fetch(args.rss), args.source or urlparse_host(args.rss))

    if args.url:
        collected += parse_page(args.url, args.source)

    if args.feeds_file:
        with open(args.feeds_file, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                try:
                    collected += parse_rss(fetch(line), urlparse_host(line))
                    print(f"已抓取: {line}")
                except Exception as e:
                    print(f"跳过 {line}: {e}", file=sys.stderr)

    existing = load_existing()
    seen = {a.get("id") for a in existing}
    added = 0
    for art in collected:
        if art["id"] in seen:
            continue
        existing.append(art)
        seen.add(art["id"])
        added += 1

    save(existing)
    print(f"\n完成:新增 {added} 篇文章,共 {len(existing)} 篇,已写入 data/articles.json")
    print("提示:前端会自动按日期倒序、统一风格渲染。若某篇缺原文链接,请手动补充 url 字段。")


if __name__ == "__main__":
    main()
