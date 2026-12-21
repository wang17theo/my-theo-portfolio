#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
一键推送到 GitHub
==================
对屏幕阅读器友好:每一步都会朗读出完整的中文句子,失败时明确说明原因。

用法:
  python tools/push_to_github.py 你的用户名 仓库名

示例:
  python tools/push_to_github.py wang17theo my-theo-portfolio

执行前需要:
  1. 电脑已安装 Git
  2. 已在 GitHub 网页上创建好同名仓库(可以为空)
  3. 已配置 Git 凭据(或用 gh CLI 登录过)

脚本会依次执行:初始化仓库、添加文件、提交、切换主分支、关联远程、推送。
不会删除或覆盖任何现有文件。
"""

import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def say(msg):
    """输出一句完整的话,便于屏幕阅读器朗读。"""
    print(msg, flush=True)


def run(cmd, label):
    say(f"正在执行:{label}。")
    try:
        result = subprocess.run(
            cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace"
        )
    except FileNotFoundError:
        say("错误:找不到 Git。请先安装 Git,再运行本脚本。")
        return False
    if result.returncode != 0:
        say(f"失败:{label}。")
        detail = (result.stderr or result.stdout or "").strip()
        if detail:
            say("详细信息:" + detail[:600])
        return False
    say(f"完成:{label}。")
    return True


def main():
    if len(sys.argv) != 3:
        say("用法:python tools/push_to_github.py 你的用户名 仓库名")
        say("示例:python tools/push_to_github.py wang17theo my-theo-portfolio")
        sys.exit(1)

    username = sys.argv[1].strip()
    repo = sys.argv[2].strip()
    remote = f"https://github.com/{username}/{repo}.git"

    say(f"开始推送。用户名是 {username},仓库名是 {repo}。")

    # 检查是否已是 git 仓库
    is_repo = os.path.isdir(os.path.join(ROOT, ".git"))
    if not is_repo:
        if not run(["git", "init"], "初始化本地仓库"):
            sys.exit(1)

    if not run(["git", "add", "."], "添加所有文件"):
        sys.exit(1)

    commit_msg = f"发布作品集站点 {__import__('datetime').date.today().isoformat()}"
    if not run(["git", "commit", "-m", commit_msg], "提交更改"):
        # 没有改动时 commit 会失败,这不算错误
        say("提示:可能没有新的改动需要提交,继续下一步。")

    if not run(["git", "branch", "-M", "main"], "设置主分支为 main"):
        sys.exit(1)

    # 处理远程仓库
    check = subprocess.run(
        ["git", "remote", "get-url", "origin"], cwd=ROOT,
        capture_output=True, text=True, encoding="utf-8", errors="replace"
    )
    if check.returncode == 0:
        say("已存在远程仓库 origin,将使用现有地址。")
        say("当前地址:" + check.stdout.strip())
    else:
        if not run(["git", "remote", "add", "origin", remote], "关联远程仓库"):
            sys.exit(1)

    if not run(["git", "push", "-u", "origin", "main"], "推送到 GitHub"):
        say("推送失败。常见原因:仓库不存在、凭据未配置、或网络问题。")
        say("请确认已在 GitHub 网页创建同名仓库,并配置好 Git 凭据后重试。")
        sys.exit(1)

    say("\n全部完成。")
    say(f"你的站点地址是:https://{username}.github.io/{repo}/")
    say("下一步:到 GitHub 仓库的 Settings,找到 Pages,把 Source 设为 main 分支并保存。")
    say("几分钟后打开上面的地址即可看到作品集。")


if __name__ == "__main__":
    main()
