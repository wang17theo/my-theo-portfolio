/* ============================================
   作品集渲染逻辑
   无障碍要点:
   - 用 textContent 渲染所有文本数据,杜绝注入破坏 DOM
   - 图片始终带 alt;加载失败时显示文字描述
   - 动态内容更新后更新 aria-live 区域计数
   ============================================ */
(function () {
  "use strict";

  // 安全创建元素:只设文本,不解析 HTML
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  // 加载 JSON,失败时给出可读提示
  async function loadJSON(path) {
    try {
      var res = await fetch(path, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (err) {
      console.error("加载失败:", path, err);
      return null;
    }
  }

  // 渲染个人资料
  function renderProfile(p) {
    if (!p) return;
    document.title = (p.name || "作品集") + " | " + (p.title || "作品集");
    setText("brand-name", p.name || "作品集");
    setText("hero-kicker", p.title || "艺术家");
    setText("hero-title", p.title || "在感知的边界工作");
    setText("hero-lead", p.intro || "");

    var about = document.getElementById("about-content");
    about.replaceChildren();
    if (p.intro) about.appendChild(el("p", null, p.intro));

    var contact = document.getElementById("contact-content");
    contact.replaceChildren();
    if (p.email) {
      var mailP = el("p", null);
      mailP.appendChild(el("span", null, "邮箱:"));
      var mail = el("a", null, p.email);
      mail.href = "mailto:" + p.email;
      mailP.appendChild(document.createTextNode(" "));
      mailP.appendChild(mail);
      contact.appendChild(mailP);
    }
    if (p.location) contact.appendChild(el("p", null, "所在地:" + p.location));

    if (Array.isArray(p.socials) && p.socials.length) {
      var ul = el("ul", "social-list");
      p.socials.forEach(function (s) {
        var li = el("li", null);
        var a = el("a", null, s.label);
        a.href = s.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.setAttribute("aria-label", s.label + "(在新窗口打开)");
        li.appendChild(a);
        ul.appendChild(li);
      });
      contact.appendChild(ul);
    }

    setText("footer-note", p.footerNote || "");
  }

  function setText(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value || "";
  }

  // 渲染作品网格
  function renderWorks(works) {
    var grid = document.getElementById("work-grid");
    var count = document.getElementById("works-count");
    grid.replaceChildren();
    if (!Array.isArray(works) || works.length === 0) {
      grid.appendChild(el("li", "empty-item", "暂无作品。"));
      setText("works-count", "");
      return;
    }
    setText("works-count", "共 " + works.length + " 件作品");

    works.forEach(function (w) {
      var li = el("li", "work-card");
      var article = el("article", null);
      article.setAttribute("aria-labelledby", "work-title-" + w.id);

      // 媒体区
      var media = el("div", "work-media");
      var img = document.createElement("img");
      img.src = w.image || "assets/placeholder.svg";
      // alt 是必填的无障碍字段;缺失时用标题兜底,绝不留空
      img.alt = w.alt || (w.title ? w.title + " 的作品图像" : "作品图像");
      img.loading = "lazy";
      img.addEventListener("error", function () {
        // 图片加载失败:用可见文字替代,保证信息不丢失
        media.replaceChildren(el("p", "no-link-hint", "[图像暂不可用]" + img.alt));
      });
      media.appendChild(img);
      article.appendChild(media);

      // 元信息
      var meta = el("div", "work-meta");
      if (w.year) meta.appendChild(el("span", "year", w.year));
      if (w.medium) meta.appendChild(el("span", "medium", w.medium));
      article.appendChild(meta);

      // 标题
      var h3 = el("h3", null, w.title || "未命名作品");
      h3.id = "work-title-" + w.id;
      article.appendChild(h3);

      // 描述
      if (w.description) article.appendChild(el("p", "desc", w.description));

      // 标签
      if (Array.isArray(w.tags) && w.tags.length) {
        var tags = el("ul", "tag-list");
        w.tags.forEach(function (t) {
          tags.appendChild(el("li", "tag", t));
        });
        tags.setAttribute("aria-label", "标签");
        article.appendChild(tags);
      }

      // 详情链接
      if (w.link) {
        var a = el("a", "work-link", "查看作品详情 →");
        a.href = w.link;
        if (/^https?:/.test(w.link)) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.setAttribute("aria-label", (w.title || "作品") + "详情(在新窗口打开)");
        } else {
          a.setAttribute("aria-label", (w.title || "作品") + "详情");
        }
        article.appendChild(a);
      }

      li.appendChild(article);
      grid.appendChild(li);
    });
  }

  // 渲染文章列表
  function renderArticles(articles) {
    var list = document.getElementById("article-list");
    var count = document.getElementById("writing-count");
    list.replaceChildren();
    if (!Array.isArray(articles) || articles.length === 0) {
      list.appendChild(el("li", "empty-item", "暂无文章。"));
      setText("writing-count", "");
      return;
    }
    setText("writing-count", "共 " + articles.length + " 篇");

    // 按日期倒序
    var sorted = articles.slice().sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || ""));
    });

    sorted.forEach(function (a) {
      var li = el("li", "article-item");
      var h3 = el("h3", "article-title");
      if (a.url) {
        var link = el("a", null, a.title || "未命名文章");
        link.href = a.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", (a.title || "文章") + "(在新窗口打开)");
        h3.appendChild(link);
      } else {
        h3.textContent = a.title || "未命名文章";
      }
      li.appendChild(h3);

      var meta = el("p", "article-meta");
      if (a.date) meta.appendChild(el("span", "date", a.date));
      if (a.source) meta.appendChild(el("span", "source", a.source));
      if (a.readingTime) meta.appendChild(el("span", "reading", "约 " + a.readingTime));
      li.appendChild(meta);

      if (a.excerpt) li.appendChild(el("p", "article-excerpt", a.excerpt));

      if (!a.url) {
        li.appendChild(el("p", "no-link-hint", "导入后请在 articles.json 中补充原文链接。"));
      }
      list.appendChild(li);
    });
  }

  // 启动
  async function init() {
    var profile = await loadJSON("data/profile.json");
    var works = await loadJSON("data/works.json");
    var articles = await loadJSON("data/articles.json");
    renderProfile(profile);
    renderWorks(works);
    renderArticles(articles);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
