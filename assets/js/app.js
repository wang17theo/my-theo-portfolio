/* ============================================
   作品集渲染逻辑 + 多语言支持
   无障碍要点:
   - 用 textContent 渲染所有文本数据,杜绝注入破坏 DOM
   - 图片始终带 alt;加载失败时显示文字描述
   - 动态内容更新后更新 aria-live 区域计数与语言切换播报
   - 语言默认跟随浏览器,可手动切换并记住选择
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

  // 语言包与数据缓存
  var I18N = null;
  var currentLocale = "zh-CN";
  var DATA = { profile: null, works: null, articles: null };

  // i18n.json 不可用时的最小中文兜底,保证动态内容仍可读
  var FALLBACK = {
    worksCount: "共 {n} 件作品",
    worksEmpty: "暂无作品。",
    workDetail: "查看作品详情 →",
    workDetailAria: "{title}详情（在新窗口打开）",
    tagListLabel: "标签",
    imageFallbackAlt: "{title} 的作品图像",
    imageGenericAlt: "作品图像",
    imageUnavailable: "[图像暂不可用]",
    articleTagLabel: "艺术类别标签",
    articlesCount: "共 {n} 条记录，分 {m} 类",
    articlesFilteredAll: "显示 {n} 条记录，共 {m} 类",
    articlesFilteredOne: "显示 {n} 条记录，类别：{cat}",
    articlesEmpty: "暂无创作记录。",
    allCategory: "全部",
    countSuffix: "{n} 条",
    readOriginal: "阅读原文 →",
    readOriginalAria: "{title}，阅读原文（在新窗口打开）",
    readingTime: "约 {t}",
    missingUrlHint: "导入后请在 articles.json 中补充原文链接。",
    contactEmail: "邮箱:",
    contactWechat: "微信号:",
    socialAria: "{label}（在新窗口打开）",
    footerBuilt: "以无障碍为标准构建",
    langLabel: "选择语言",
    langChanged: "页面语言已切换为：{lang}"
  };

  function t(key, vars) {
    var locales = (I18N && I18N.locales) || {};
    var dict = (locales[currentLocale] && locales[currentLocale].strings) || {};
    var zh = (locales["zh-CN"] && locales["zh-CN"].strings) || {};
    var raw = dict[key] || zh[key] || FALLBACK[key] || key;
    return String(raw).replace(/\{(\w+)\}/g, function (_, k) {
      return vars && vars[k] !== undefined ? String(vars[k]) : "{" + k + "}";
    });
  }

  function catName(cat) {
    var loc = I18N && I18N.locales && I18N.locales[currentLocale];
    return (loc && loc.categories && loc.categories[cat]) || cat;
  }

  function supportedLocales() {
    return I18N && I18N.locales ? Object.keys(I18N.locales) : ["zh-CN"];
  }

  function localeLabel(code) {
    var loc = I18N && I18N.locales && I18N.locales[code];
    return (loc && loc.label) || code;
  }

  // 检测浏览器语言:繁体中文/简体中文/日/韩/英,其他语言回退英文
  function detectLocale() {
    var allowed = supportedLocales();
    var saved = null;
    try { saved = localStorage.getItem("portfolio-locale"); } catch (e) {}
    if (saved && allowed.indexOf(saved) >= 0) return saved;

    var list = (navigator.languages && navigator.languages.length)
      ? navigator.languages
      : [navigator.language || "en"];
    for (var i = 0; i < list.length; i++) {
      var low = String(list[i] || "").toLowerCase();
      if (/^zh/.test(low)) {
        if (/hant|[-_]tw|[-_]hk|[-_]mo/.test(low) && allowed.indexOf("zh-TW") >= 0) return "zh-TW";
        if (allowed.indexOf("zh-CN") >= 0) return "zh-CN";
      }
      if (/^ja/.test(low) && allowed.indexOf("ja") >= 0) return "ja";
      if (/^ko/.test(low) && allowed.indexOf("ko") >= 0) return "ko";
      if (/^en/.test(low) && allowed.indexOf("en") >= 0) return "en";
    }
    return allowed.indexOf("en") >= 0 ? "en" : (I18N && I18N.default) || "zh-CN";
  }

  function applyLocale(locale, announce) {
    var allowed = supportedLocales();
    if (allowed.indexOf(locale) < 0) locale = (I18N && I18N.default) || "zh-CN";
    currentLocale = locale;
    document.documentElement.lang = locale;

    try { localStorage.setItem("portfolio-locale", locale); } catch (e) {}

    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", t("metaDescription"));

    document.querySelectorAll("[data-i18n]").forEach(function (node) {
      node.textContent = t(node.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (node) {
      node.setAttribute("aria-label", t(node.getAttribute("data-i18n-aria")));
    });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (node) {
      node.setAttribute("alt", t(node.getAttribute("data-i18n-alt")));
    });

    var select = document.getElementById("lang-select");
    if (select) select.value = locale;

    if (DATA.profile) renderProfile(DATA.profile);
    if (DATA.works) renderWorks(DATA.works);
    if (DATA.articles) renderArticles(DATA.articles);

    if (announce) setText("lang-status", t("langChanged", { lang: localeLabel(locale) }));
  }

  // 取当前语言下的资料;简体中文直接以 profile.json 为准,便于日常维护
  function localizedProfile(p) {
    var loc = I18N && I18N.locales && I18N.locales[currentLocale];
    var ov = (loc && loc.profile) || {};
    var out = Object.assign({}, p);
    ["name", "title", "intro", "footerNote"].forEach(function (k) {
      if (ov[k]) out[k] = ov[k];
    });
    return out;
  }

  function socialLabel(s) {
    return (s.labelKey && t(s.labelKey)) || s.label || "";
  }

  // 渲染个人资料与联系方式
  function renderProfile(p) {
    if (!p) return;
    var lp = localizedProfile(p);
    document.title = (lp.name || "作品集") + " | " + (lp.title || "作品集");
    setText("brand-name", lp.name || "作品集");
    setText("hero-kicker", lp.title || t("heroKicker"));
    setText("hero-title", t("heroTitle"));
    setText("hero-lead", t("heroLead"));

    var about = document.getElementById("about-content");
    about.replaceChildren();
    if (lp.intro) {
      String(lp.intro).split(/\n\s*\n/).forEach(function (para) {
        var text = para.trim();
        if (text) about.appendChild(el("p", null, text));
      });
    }

    var contact = document.getElementById("contact-content");
    contact.replaceChildren();
    if (p.email) {
      var mailP = el("p", null);
      mailP.appendChild(el("span", null, t("contactEmail")));
      var mail = el("a", null, p.email);
      mail.href = "mailto:" + p.email;
      mailP.appendChild(document.createTextNode(" "));
      mailP.appendChild(mail);
      contact.appendChild(mailP);
    }
    if (p.wechat) {
      var wxP = el("p", null);
      wxP.appendChild(el("span", null, t("contactWechat")));
      wxP.appendChild(document.createTextNode(" "));
      wxP.appendChild(el("span", null, p.wechat));
      contact.appendChild(wxP);
    }

    if (Array.isArray(p.socials) && p.socials.length) {
      var ul = el("ul", "social-list");
      p.socials.forEach(function (s) {
        var label = socialLabel(s);
        var li = el("li", null);
        var a = el("a", null, label);
        a.href = s.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.setAttribute("aria-label", t("socialAria", { label: label }));
        li.appendChild(a);
        ul.appendChild(li);
      });
      contact.appendChild(ul);
    }

    setText("footer-note", lp.footerNote || "");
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
      grid.appendChild(el("li", "empty-item", t("worksEmpty")));
      setText("works-count", "");
      return;
    }
    setText("works-count", t("worksCount", { n: works.length }));

    works.forEach(function (w) {
      var li = el("li", "work-card");
      var article = el("article", null);
      article.setAttribute("aria-labelledby", "work-title-" + w.id);

      // 图片创建:alt 必填,失败时以可见文字替代,保证信息不丢失
      function makeImage(src, alt) {
        var img = document.createElement("img");
        img.src = src;
        img.alt = alt || (w.title ? t("imageFallbackAlt", { title: w.title }) : t("imageGenericAlt"));
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("error", function () {
          var holder = img.parentNode;
          if (holder) holder.replaceChildren(el("p", "no-link-hint", t("imageUnavailable") + img.alt));
        });
        return img;
      }

      // 主图区;竖幅作品使用 contain 保留完整画面,不裁切
      var media = el("div", "work-media" + (w.imageFit === "contain" ? " work-media--contain" : ""));
      media.appendChild(makeImage(w.image || "assets/placeholder.svg", w.alt));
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

      // 描述:按空行拆段,读屏可逐段朗读
      if (w.description) {
        String(w.description).split(/\n\s*\n/).forEach(function (para) {
          var txt = para.trim();
          if (txt) article.appendChild(el("p", "desc", txt));
        });
      }

      // 展览与创作过程图像:全部带独立 alt,顺序呈现,不依赖鼠标交互
      if (Array.isArray(w.gallery) && w.gallery.length) {
        var gal = el("ul", "work-gallery");
        gal.setAttribute("aria-label", t("workGalleryLabel"));
        w.gallery.forEach(function (item) {
          var li = el("li", "work-gallery-item");
          li.appendChild(makeImage(item.src, item.alt));
          gal.appendChild(li);
        });
        article.appendChild(gal);
      }

      // 标签
      if (Array.isArray(w.tags) && w.tags.length) {
        var tags = el("ul", "tag-list");
        w.tags.forEach(function (item) {
          tags.appendChild(el("li", "tag", item));
        });
        tags.setAttribute("aria-label", t("tagListLabel"));
        article.appendChild(tags);
      }

      // 详情链接
      if (w.link) {
        var a = el("a", "work-link", w.linkType === "article" ? t("workArticleLink") : t("workDetail"));
        a.href = w.link;
        if (/^https?:/.test(w.link)) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.setAttribute("aria-label", t("workDetailAria", { title: w.title || "作品" }));
        } else {
          a.setAttribute("aria-label", t("workDetailAria", { title: w.title || "作品" }).replace(t("openInNewWindow"), ""));
        }
        article.appendChild(a);
      }

      li.appendChild(article);
      grid.appendChild(li);
    });
  }

  // 艺术类别的固定呈现顺序(按创作脉络)，"全部"按钮固定排在最后
  var CATEGORY_ORDER = [
    "行为与表演",
    "触觉与装置",
    "声音与影像",
    "实验创作与文字",
    "工作坊与共创",
    "展览与展讯"
  ];

  // 同日排序:上篇在上、下篇在下
  function partRank(title) {
    var str = String(title || "");
    if (str.indexOf("上篇") >= 0 || str.indexOf("（上）") >= 0 || str.indexOf("(上)") >= 0) return 0;
    if (str.indexOf("下篇") >= 0 || str.indexOf("（下）") >= 0 || str.indexOf("(下)") >= 0) return 1;
    return 2;
  }

  function byDateDesc(a, b) {
    var cmp = String(b.date || "").localeCompare(String(a.date || ""));
    if (cmp !== 0) return cmp;
    return partRank(a.title) - partRank(b.title);
  }

  // 渲染创作记录：按类别分组，组内由近到远，支持类别筛选
  function renderArticles(articles) {
    var filterBar = document.getElementById("category-filter");
    var groupsBox = document.getElementById("article-groups");
    var count = document.getElementById("writing-count");
    filterBar.replaceChildren();
    groupsBox.replaceChildren();

    if (!Array.isArray(articles) || articles.length === 0) {
      groupsBox.appendChild(el("p", "empty-item", t("articlesEmpty")));
      setText("writing-count", "");
      return;
    }

    var sorted = articles.slice().sort(byDateDesc);

    // 归类(用原始中文类别作内部键,切换语言时筛选状态不失效)
    var buckets = {};
    sorted.forEach(function (a) {
      var cat = a.category || "其他";
      if (!buckets[cat]) buckets[cat] = [];
      buckets[cat].push(a);
    });

    var cats = CATEGORY_ORDER.filter(function (c) { return buckets[c] && buckets[c].length; });
    Object.keys(buckets).forEach(function (c) {
      if (cats.indexOf(c) < 0) cats.push(c);
    });

    setText("writing-count", t("articlesCount", { n: sorted.length, m: cats.length }));

    // 筛选按钮：各类别按固定顺序，全部排最后
    function selectCategory(cat) {
      var buttons = filterBar.querySelectorAll("button");
      buttons.forEach(function (btn) {
        var active = btn.getAttribute("data-category") === cat;
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        btn.className = active ? "cat-btn is-active" : "cat-btn";
      });
      var groups = groupsBox.querySelectorAll(".category-group");
      var shown = 0;
      groups.forEach(function (g) {
        var visible = (cat === "全部") || (g.getAttribute("data-category") === cat);
        g.hidden = !visible;
        if (visible) shown += Number(g.getAttribute("data-count") || 0);
      });
      setText("writing-count", cat === "全部"
        ? t("articlesFilteredAll", { n: shown, m: cats.length })
        : t("articlesFilteredOne", { n: shown, cat: catName(cat) }));
    }

    cats.forEach(function (cat) {
      var btn = el("button", "cat-btn", catName(cat) + "（" + buckets[cat].length + "）");
      btn.type = "button";
      btn.setAttribute("data-category", cat);
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", function () { selectCategory(cat); });
      filterBar.appendChild(btn);
    });

    var allBtn = el("button", "cat-btn is-active", t("allCategory") + "（" + sorted.length + "）");
    allBtn.type = "button";
    allBtn.setAttribute("data-category", "全部");
    allBtn.setAttribute("aria-pressed", "true");
    allBtn.addEventListener("click", function () { selectCategory("全部"); });
    filterBar.appendChild(allBtn);

    // 每个类别一个分组，组内已按日期由近到远
    cats.forEach(function (cat, idx) {
      var group = el("section", "category-group");
      group.setAttribute("data-category", cat);
      group.setAttribute("data-count", String(buckets[cat].length));
      var headingId = "cat-heading-" + idx;
      group.setAttribute("aria-labelledby", headingId);

      var h3 = el("h3", "category-group-title");
      h3.id = headingId;
      h3.appendChild(el("span", null, catName(cat)));
      h3.appendChild(el("span", "category-group-count", t("countSuffix", { n: buckets[cat].length })));
      group.appendChild(h3);

      var list = el("ul", "article-list");
      buckets[cat].forEach(function (a) {
        var li = el("li", "article-item");
        var h4 = el("h4", "article-title");
        if (a.url) {
          var link = el("a", null, a.title || "未命名记录");
          link.href = a.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.setAttribute("aria-label", t("socialAria", { label: a.title || "记录" }));
          h4.appendChild(link);
        } else {
          h4.textContent = a.title || "未命名记录";
        }
        li.appendChild(h4);

        var meta = el("p", "article-meta");
        if (a.date) meta.appendChild(el("span", "date", a.date));
        if (a.source) meta.appendChild(el("span", "source", a.source));
        if (a.readingTime) meta.appendChild(el("span", "reading", t("readingTime", { t: a.readingTime })));
        li.appendChild(meta);

        if (Array.isArray(a.tags) && a.tags.length) {
          var tags = el("ul", "tag-list");
          tags.setAttribute("aria-label", t("articleTagLabel"));
          a.tags.forEach(function (item) { tags.appendChild(el("li", "tag", item)); });
          li.appendChild(tags);
        }

        if (a.excerpt) li.appendChild(el("p", "article-excerpt", a.excerpt));

        if (a.url) {
          var readLink = el("a", "work-link article-read-link", t("readOriginal"));
          readLink.href = a.url;
          readLink.target = "_blank";
          readLink.rel = "noopener noreferrer";
          readLink.setAttribute("aria-label", t("readOriginalAria", { title: a.title || "记录" }));
          li.appendChild(readLink);
        } else {
          li.appendChild(el("p", "no-link-hint", t("missingUrlHint")));
        }
        list.appendChild(li);
      });
      group.appendChild(list);
      groupsBox.appendChild(group);
    });
  }

  // 启动
  async function init() {
    I18N = await loadJSON("data/i18n.json");
    if (!I18N || !I18N.locales) {
      I18N = { default: "zh-CN", locales: { "zh-CN": { label: "简体中文", strings: {}, categories: {} } } };
    }

    // 填充语言下拉框(以语言包为准)
    var select = document.getElementById("lang-select");
    if (select) {
      select.replaceChildren();
      Object.keys(I18N.locales).forEach(function (code) {
        var opt = el("option", null, localeLabel(code));
        opt.value = code;
        select.appendChild(opt);
      });
      select.addEventListener("change", function () {
        applyLocale(select.value, true);
      });
    }

    applyLocale(detectLocale(), false);

    DATA.profile = await loadJSON("data/profile.json");
    DATA.works = await loadJSON("data/works.json");
    DATA.articles = await loadJSON("data/articles.json");
    renderProfile(DATA.profile);
    renderWorks(DATA.works);
    renderArticles(DATA.articles);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
