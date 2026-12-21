#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
本地素材自动排版工具
====================
用法:
  1. 把作品图片放进 works/ 目录下的一个子文件夹,例如 works/我的新作品/
  2. 运行:  python tools/add_work.py
  3. 脚本会扫描所有图片,自动追加到 data/works.json,风格与现有作品一致

无障碍提醒:
  alt 文本对屏幕阅读器至关重要。脚本会为每个新作品生成 alt 占位符,
  你必须打开 data/works.json 把占位符改成真实描述。脚本会在终端高亮提示。

零第三方依赖:只用 Python 标准库。
"""

import json
import os
import sys
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKS_DIR = os.path.join(ROOT, "works")
ASSETS_DIR = os.path.join(ROOT, "assets")
DATA_FILE = os.path.join(ROOT, "data", "works.json")

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"}


def read_json(path):
    if not os.path.exists(path):
        return []
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def image_size(path):
    """尽量读取图片尺寸;失败返回 None。纯标准库,支持 PNG/JPEG/GIF/WebP。"""
    ext = os.path.splitext(path)[1].lower()
    try:
        with open(path, "rb") as f:
            head = f.read(32)
        if ext == ".png" and head[:8] == b"\x89PNG\r\n\x1a\n":
            w = int.from_bytes(head[16:20], "big")
            h = int.from_bytes(head[20:24], "big")
            return w, h
        if ext in (".jpg", ".jpeg"):
            with open(path, "rb") as f:
                data = f.read()
            i = 2
            while i < len(data) - 9:
                if data[i] != 0xFF:
                    i += 1
                    continue
                marker = data[i + 1]
                if marker in (0xC0, 0xC1, 0xC2, 0xC3):
                    h = int.from_bytes(data[i + 5:i + 7], "big")
                    w = int.from_bytes(data[i + 7:i + 9], "big")
                    return w, h
                if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
                    i += 2
                    continue
                seg = int.from_bytes(data[i + 2:i + 4], "big")
                i += 2 + seg
        if ext == ".gif" and head[:6] in (b"GIF87a", b"GIF89a"):
            w = int.from_bytes(head[6:8], "little")
            h = int.from_bytes(head[8:10], "little")
            return w, h
    except Exception:
        pass
    return None


def describe_image(path):
    """生成供屏幕阅读器使用的 alt 占位描述,含文件名与尺寸信息。"""
    size = image_size(path)
    name = os.path.splitext(os.path.basename(path))[0]
    if size:
        return f"[待补充描述] {name},尺寸 {size[0]}×{size[1]} 像素"
    return f"[待补充描述] {name}"


def main():
    if not os.path.isdir(WORKS_DIR):
        print("找不到 works/ 目录。请先创建它。")
        sys.exit(1)

    works = read_json(DATA_FILE)
    existing_images = {w.get("image") for w in works}
    added = 0

    # 扫描 works/ 下每个子文件夹里的图片
    for name in sorted(os.listdir(WORKS_DIR)):
        folder = os.path.join(WORKS_DIR, name)
        if not os.path.isdir(folder):
            continue
        images = sorted(
            f for f in os.listdir(folder)
            if os.path.splitext(f)[1].lower() in IMAGE_EXTS
        )
        if not images:
            continue

        # 读该文件夹里的 description.txt 作为作品描述(可选)
        desc_file = os.path.join(folder, "description.txt")
        description = ""
        if os.path.exists(desc_file):
            with open(desc_file, "r", encoding="utf-8") as f:
                description = f.read().strip()

        # 读标签文件 tags.txt(可选,逗号分隔)
        tags_file = os.path.join(folder, "tags.txt")
        tags = []
        if os.path.exists(tags_file):
            with open(tags_file, "r", encoding="utf-8") as f:
                tags = [t.strip() for t in f.read().split(",") if t.strip()]

        first_image = images[0]
        rel_image = f"works/{name}/{first_image}"
        if rel_image in existing_images:
            continue  # 已导入过,跳过

        entry = {
            "id": f"work-{date.today().strftime('%Y%m%d')}-{added + 1:03d}",
            "title": name,
            "year": str(date.today().year),
            "medium": "跨媒体",
            "alt": describe_image(os.path.join(folder, first_image)),
            "image": rel_image,
            "description": description or "请补充作品说明。",
            "tags": tags or ["新作品"],
            "link": "",
            "featured": False,
        }
        works.append(entry)
        existing_images.add(rel_image)
        added += 1

        # 若一个文件夹有多张图,其余作为附加条目
        for extra in images[1:]:
            rel_extra = f"works/{name}/{extra}"
            if rel_extra in existing_images:
                continue
            works.append({
                "id": f"work-{date.today().strftime('%Y%m%d')}-{added + 1:03d}",
                "title": f"{name} — {os.path.splitext(extra)[0]}",
                "year": str(date.today().year),
                "medium": "跨媒体",
                "alt": describe_image(os.path.join(folder, extra)),
                "image": rel_extra,
                "description": description or "请补充作品说明。",
                "tags": tags or ["新作品"],
                "link": "",
                "featured": False,
            })
            existing_images.add(rel_extra)
            added += 1

    if added == 0:
        print("没有发现新作品。请确认图片已放入 works/ 的子文件夹中。")
        return

    write_json(DATA_FILE, works)
    print(f"\n完成:新增 {added} 件作品,已写入 data/works.json")
    print("\n[无障碍必做] 请打开 data/works.json,把每条的 alt 字段从")
    print("  [待补充描述] ...  改成真实、具体的画面描述。")
    print("屏幕阅读器会把 alt 读给视障访客,留占位符等于没有描述。\n")


if __name__ == "__main__":
    main()
