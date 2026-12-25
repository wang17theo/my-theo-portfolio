# 作品集主页 —— 使用与维护手册

本文件为纯文本结构,适配屏幕阅读器。所有章节用标题分隔,可用标题导航跳转。

---

## 一、这个站点是什么

一个基于 GitHub Pages 的静态作品集主页。特点:

- 无障碍优先:按 WCAG 2.1 AA 标准构建,支持键盘导航和屏幕阅读器。
- 简约雅致:画廊式编辑风格,所有内容自动套用统一排版。
- 数据驱动:作品和文章都存在 JSON 文件里,改数据不改代码。
- 两个工具:本地素材自动排版、外部文章抓取导入。

---

## 二、目录结构

```
portfolio/
├── index.html              主页
├── CNAME                   自定义域名声明(内容为 theo17.top,不要删除)
├── assets/
│   ├── css/style.css       样式(一般不用动)
│   ├── js/app.js           渲染逻辑(一般不用动)
│   ├── logo.svg            个人标志
│   └── placeholder.svg     图片占位符
├── data/
│   ├── profile.json        个人信息:名字、简介、邮箱、微信号、社交链接
│   ├── i18n.json           多语言包:界面文案与类别名称翻译
│   ├── works.json          作品列表
│   └── articles.json       创作记录(含艺术类别与标签)
├── works/                  放本地作品素材(图片)
├── tools/
│   ├── add_work.py         本地素材自动排版工具
│   └── import_articles.py  文章抓取导入工具
└── README.md               本手册
```

你日常主要碰三处:`data/` 里的 JSON、`works/` 文件夹、以及 `tools/` 里的两个脚本。`data/i18n.json` 只在你增删语言时才会用到。

---

## 三、第一次使用:改成你自己的信息

打开 `data/profile.json`,用文本编辑器修改以下字段:

- `name`:你的名字
- `title`:你的头衔,如"跨界艺术家"
- `intro`:个人简介
- `email`:联系邮箱
- `wechat`:微信号(纯文本展示,不生成链接)
- `socials`:社交链接数组,每项含 `label`(名称)和 `url`(地址);可选 `labelKey` 用于多语言显示

保存后刷新页面即可看到变化。不需要运行任何脚本。

### 多语言说明

页面右上角有语言选择器,默认自动识别访问者的浏览器语言(简体中文 / 繁體中文 / English / 日本語 / 한국어),手动选择后会记住该选择。其他语言的浏览器默认显示英文。

- 界面文案、类别名称、个人简介与头衔的翻译都在 `data/i18n.json` 里。
- 简体中文的简介和联系方式以 `data/profile.json` 为准;改中文文案只改 `profile.json`,如需让其他语言同步,再改 `i18n.json` 里对应语言的 `profile` 字段。
- 要新增一种语言:在 `locales` 下复制一份现有语言块,改代码(如 `fr`)、`label`、`strings` 和 `categories`,页面下拉框会自动多出该选项。
- 作品标题、创作记录标题与正文保留原始语言(中文),不随机翻译。

---

## 四、添加作品:方法一(推荐,自动排版)

适合批量添加图片作品。

### 步骤 1:放素材

在 `works/` 下建一个子文件夹,名字就是作品名。例如:

```
works/我的新作品/
    ├── 主图.jpg
    ├── 细节图.jpg
    ├── description.txt   (可选:作品说明)
    └── tags.txt          (可选:标签,用逗号分隔)
```

`description.txt` 写作品说明文字。`tags.txt` 写标签,如:`影像,装置,2026`。

### 步骤 2:运行脚本

在这个目录打开终端,运行:

```
python tools/add_work.py
```

脚本会扫描 `works/` 下所有图片,自动追加到 `data/works.json`,并生成统一风格的作品条目。重复运行不会重复导入。

### 步骤 3:填写 alt 描述(无障碍必做)

脚本会提示你打开 `data/works.json`,把每条作品里的 `alt` 字段从 `[待补充描述]` 改成真实的画面描述。

**这一步不能跳过。** 屏幕阅读器会把 alt 读给视障访客。示例:

```
"alt": "一件由多块屏幕组成的影像装置,画面呈现流动的光影。"
```

写好描述,刷新页面即可。

---

## 五、添加作品:方法二(手动编辑 JSON)

适合单个作品,或需要精细控制。

打开 `data/works.json`,在数组里追加一个对象:

```json
{
  "id": "唯一编号,如 work-003",
  "title": "作品标题",
  "year": "2026",
  "medium": "媒介,如 影像装置",
  "alt": "画面的文字描述(必填)",
  "image": "works/文件夹/图片.jpg",
  "description": "作品说明",
  "tags": ["标签一", "标签二"],
  "link": "作品详情页地址,没有就留空字符串",
  "featured": false
}
```

字段说明:

- `alt`:必填。图片的文字描述。
- `image`:图片路径。放在 `works/` 里就写 `works/...`,放在 `assets/` 里就写 `assets/...`。
- `link`:有外部详情页就填完整网址,没有就留空。
- `featured`:是否精选。目前前端不区分,保留备用。

---

## 六、导入外部文章

支持 RSS 订阅源和单个网页。

### 从 RSS 导入(推荐)

```
python tools/import_articles.py --rss "订阅源地址" --source "来源名称"
```

示例:

```
python tools/import_articles.py --rss "https://example.com/feed.xml" --source "我的博客"
```

### 批量导入多个订阅源

新建一个 `feeds.txt`,每行写一个 RSS 地址,然后:

```
python tools/import_articles.py --feeds-file feeds.txt
```

### 从单个网页导入

```
python tools/import_articles.py --url "https://example.com/post/1" --source "知乎"
```

导入的文章自动写入 `data/articles.json`,前端按日期倒序、统一风格渲染。重复导入不会重复添加。

如果某篇文章缺原文链接,手动打开 `data/articles.json` 补上 `url` 字段。

### 创作记录的类别与标签

主页的"创作记录"按 `category` 字段分门别类展示,每个类别内按日期由近到远排列。当前类别:

- 行为与表演
- 触觉与装置
- 声音与影像
- 实验创作与文字
- 工作坊与共创
- 展览与展讯

分类切换按钮按上述顺序排列,"全部"按钮排在最后。修改类别时需同步更新 `data/i18n.json` 中各语言的 `categories` 映射与 `assets/js/app.js` 中的 `CATEGORY_ORDER`。

每条记录还有 `tags` 数组,放具体的艺术类别标签,例如"行为艺术""触觉艺术""口述影像""无障碍艺术"。

从公众号或 RSS 导入的记录,如果需要归类,告诉我标题和你想放的类别,我帮你写进 `articles.json`。没有 `category` 的条目会归入"其他"类别。

---

## 七、如何找到某个平台的 RSS 地址

- 多数博客:在网址后加 `/feed` 或 `/atom.xml` 或 `/rss.xml`。
- 知乎专栏、微信公众号等:可用 RSSHub 等服务转换。
- 不确定时:搜索"平台名 + RSS",或问我,我帮你找。

---

## 八、无障碍说明(本站已内置)

- 键盘导航:按 Tab 可遍历所有链接,焦点有清晰描边。页面顶部有"跳转到主要内容"链接。
- 屏幕阅读器:使用语义化标签(导航、主内容、区块、页脚),标题层级正确,列表结构完整。
- 图片:所有作品图都有 alt 描述,加载失败时显示文字替代。
- 对比度:正文对比度超过 10:1,强调色超过 6:1,均高于 WCAG AA 标准。
- 减少动态:系统开启"减少动态效果"时,滚动动画自动关闭。
- 高对比度:Windows 高对比度模式下自动适配。
- 缩放:页面在 200% 缩放下布局正常。
- 深色模式:跟随系统偏好自动切换。

---

## 九、更新到 GitHub(发布)

改完文件后,需要推送到 GitHub 才会在线上生效。两种路径:

### 路径 A:让我帮你推送(推荐)

直接告诉我"把作品集推到 GitHub",我会用已连接的 GitHub 工具更新仓库 `my-theo-portfolio` 的文件。你不用敲任何命令。

### 路径 B:一键推送脚本(推荐手动方式)

为你准备了一个屏幕阅读器友好的推送脚本。它会逐步朗读每一步的进度,失败时明确说明原因。

前提:先在 GitHub 网页上创建一个空仓库(名字自定,如 `my-theo-portfolio`),并确认电脑已安装 Git、已配置登录凭据。

打开终端,进入 portfolio 目录,运行:

```
python tools/push_to_github.py 你的用户名 仓库名
```

示例:

```
python tools/push_to_github.py wang17theo my-theo-portfolio
```

脚本会自动完成初始化、提交、关联远程、推送。成功后会告诉你站点地址。

### 路径 C:手动 git 命令

如果你更习惯自己敲命令:

1. 打开终端,进入 portfolio 目录。
2. 依次运行:

```
git init
git add .
git commit -m "更新作品集"
git branch -M main
git remote add origin https://github.com/你的用户名/仓库名.git
git push -u origin main
```

### 最后一步:启用 Pages

无论用哪条路径,推送后都要到 GitHub 仓库设置里,找到 Pages,源选择 `main` 分支,保存。几分钟后访问 `https://你的用户名.github.io/仓库名/` 即可看到。

### 自定义域名 theo17.top

仓库根目录的 `CNAME` 文件写有 `theo17.top`,这是自定义域名的声明。**任何情况下都不要删除或覆盖这个文件**,否则自定义域会立即失效。

域名在 GNAME 购买,解析由 GNAME 默认 DNS 管理。GitHub 仓库的 Settings → Pages → Custom domain 里填 `theo17.top` 并保存,再勾选 Enforce HTTPS;GNAME 侧把 `@` 的 A 记录指向 GitHub Pages 的四个 IP,并给 `www` 加一条指向 `wang17theo.github.io` 的 CNAME 记录。具体记录值以对话中给出的配置表为准。

---

## 十、遇到问题

任何步骤卡住,直接告诉我报错信息或你想做什么,我来帮你处理。特别是:

- 找不到 RSS 地址 → 我帮你找
- JSON 改错了导致页面空白 → 我帮你修复
- 推送失败 → 把报错贴给我

---

本手册会随着站点更新同步维护。
