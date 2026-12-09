// Skin Assistant consent page. No cookies, no storage, no third-party code. The personal code is read from the
// part after "#" (never sent to GitHub) and sent only with the signed answers to the bot's Apps Script web app.
(function () {
  "use strict";
  var cfg = window.SKIN_CONSENT || {};
  var token = (location.hash || "").replace(/^#/, "");
  var form = null, raw = null, version = null;
  var lang = /^ru\b/i.test(navigator.language || "") ? "ru" : "en";
  var state = { a: null, b: null, minor: false, name: "", guardian: "", sig: false, sent: false, init: {} };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") node.textContent = attrs[k];
      else if (k === "class") node.className = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function pair(bold, rest) {
    var p = el("span");
    if (bold) p.appendChild(el("strong", { text: rest ? bold + " " : bold }));
    if (rest) p.appendChild(document.createTextNode(rest));
    return p;
  }
  function today() {
    var d = new Date();
    return d.toLocaleDateString(lang === "ru" ? "ru-RU" : "en-US", { year: "numeric", month: "long", day: "numeric" });
  }
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function validName(s) { return /^[A-Za-zÀ-ÖØ-öø-ÿА-Яа-яЁё][A-Za-zÀ-ÖØ-öø-ÿА-Яа-яЁё' .\-]{1,79}$/.test((s || "").trim()); }
  function s1Items() {
    var s1 = form && form.section1;
    if (!s1) return 0;
    return s1.groups.reduce(function (n, g) { return n + g.items.length; }, 0);
  }
  function s1Done() {
    var total = s1Items(), n = 0;
    for (var k in state.init) if (state.init[k]) n++;
    return n === total;
  }
  function ready() {
    return state.a && state.b && validName(state.name) && state.sig && s1Done() &&
      (!state.minor || validName(state.guardian));
  }

  function radio(group, key, pairText) {
    var input = el("input", { type: "radio", name: group, value: key });
    if (state[group] === key) input.checked = true;
    input.addEventListener("change", function () { state[group] = key; update(); });
    return el("label", { class: "opt" }, [input, pair(pairText[0], pairText[1])]);
  }
  function textField(id, label, key) {
    var input = el("input", { type: "text", id: id, autocomplete: "name", maxlength: "80" });
    input.value = state[key];
    input.addEventListener("input", function () { state[key] = input.value; update(); });
    return el("div", { class: "field" }, [el("label", { for: id, text: label }), input]);
  }

  var button, errorBox;
  function update() { if (button) button.disabled = !ready() || state.sent; }

  function render() {
    document.documentElement.lang = lang;
    document.getElementById("lang-en").setAttribute("aria-pressed", lang === "en");
    document.getElementById("lang-ru").setAttribute("aria-pressed", lang === "ru");
    var t = form[lang], root = document.getElementById("form");
    var draft = document.getElementById("draft");
    draft.hidden = !cfg.draft;
    draft.textContent = t.draft;
    root.textContent = "";
    if (state.sent) { root.appendChild(el("p", { class: "thanks", text: t.thanks })); return; }
    if (!/^[A-Za-z0-9_-]{22}$/.test(token)) { root.appendChild(el("p", { class: "error", text: t.errors.link })); return; }
    var biz = form.business;
    root.appendChild(el("h1", { text: t.title }));
    root.appendChild(el("p", { class: "business", text: biz.name + " · " + biz.person + " · " + biz.email }));
    root.appendChild(el("p", { text: t.date_label + ": " + today() }));
    if (form.section1) {
      var s1 = form.section1, idx = 0;            // Face Reality's official text, English, verbatim
      root.appendChild(el("h2", { text: t.s1_heading }));
      if (t.s1_note) root.appendChild(el("p", { class: "note", text: t.s1_note }));
      var s1box = el("div", { lang: "en" });
      s1box.appendChild(el("h3", { text: s1.title }));
      s1box.appendChild(el("p", { text: s1.intro }));
      root.appendChild(s1box);
      root.appendChild(el("p", { class: "note", text: t.s1_online_note }));
      s1.groups.forEach(function (g) {
        root.appendChild(el("h3", { lang: "en", text: g.heading }));
        var box = el("fieldset");
        g.items.forEach(function (item) {
          var key = "i" + (idx++);
          var input = el("input", { type: "checkbox" });
          input.checked = !!state.init[key];
          input.addEventListener("change", function () { state.init[key] = input.checked; update(); });
          box.appendChild(el("label", { class: "opt" }, [input, el("span", { text: item })]));
        });
        root.appendChild(box);
      });
      root.appendChild(el("p", { lang: "en", text: s1.photo }));
      root.appendChild(el("p", { class: "note", text: t.s1_photo_note }));
      root.appendChild(el("p", { lang: "en", text: s1.closing }));
      root.appendChild(el("p", { class: "label", text: s1.copyright }));
      root.appendChild(el("h2", { text: t.additional }));
    }
    root.appendChild(el("h2", { text: t.part_a.heading }));
    if (t.part_a.intro) root.appendChild(el("p", { text: t.part_a.intro }));
    (t.part_a.paragraphs || []).forEach(function (text) { root.appendChild(el("p", { text: text })); });
    if (t.part_a.bullets) root.appendChild(el("ul", {}, t.part_a.bullets.map(function (b) { return el("li", {}, [pair(b[0], b[1])]); })));
    if (t.part_a.choice_note) root.appendChild(el("p", { class: "note", text: t.part_a.choice_note }));
    root.appendChild(el("fieldset", {}, ["agree", "disagree"].map(function (k) { return radio("a", k, t.part_a.options[k]); })));
    root.appendChild(el("h2", { text: t.part_b.heading }));
    if (t.part_b.intro) root.appendChild(el("p", { text: t.part_b.intro }));
    root.appendChild(el("fieldset", {}, ["yes", "no_face", "no"].map(function (k) { return radio("b", k, t.part_b.options[k]); })));
    root.appendChild(el("p", { text: t.part_b.after }));
    root.appendChild(el("h2", { text: t.signature.heading }));
    var minor = el("input", { type: "checkbox", id: "minor" });
    minor.checked = state.minor;
    minor.addEventListener("change", function () { state.minor = minor.checked; render(); });
    root.appendChild(el("label", { class: "opt" }, [minor, el("span", { text: t.signature.minor_switch })]));
    root.appendChild(textField("name", state.minor ? t.signature.client_name_label : t.signature.name_label, "name"));
    if (state.minor) root.appendChild(textField("guardian", t.signature.guardian_label, "guardian"));
    var sig = el("input", { type: "checkbox", id: "sig" });
    sig.checked = state.sig;
    sig.addEventListener("change", function () { state.sig = sig.checked; update(); });
    root.appendChild(el("label", { class: "opt" }, [sig, el("span", { text: t.signature.checkbox })]));
    button = el("button", { type: "button", class: "submit", text: t.button });
    button.addEventListener("click", submit);
    errorBox = el("p", { class: "error", role: "alert" });
    root.appendChild(button);
    root.appendChild(errorBox);
    update();
  }

  function submit() {
    var t = form[lang];
    if (!ready()) { errorBox.textContent = t.errors.fill; return; }
    if (!cfg.endpoint) { errorBox.textContent = t.errors.send; return; }
    button.disabled = true;
    errorBox.textContent = "";
    var payload = { t: token, v: version, lang: lang, a: state.a, b: state.b, name: state.name.trim(),
                    minor: state.minor, guardian: state.minor ? state.guardian.trim() : "", sig: true };
    if (s1Items()) payload.s1 = "agreed";       // every Section 1 item ticked (button stays off otherwise)
    var body = JSON.stringify(payload);
    fetch(cfg.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body,
                          redirect: "follow", credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.ok) { state.sent = true; history.replaceState(null, "", location.pathname); render(); }
        else { errorBox.textContent = res && res.error === "later" ? t.errors.later : t.errors.send; button.disabled = false; }
      })
      .catch(function () { errorBox.textContent = t.errors.send; button.disabled = false; });
  }

  document.getElementById("lang-en").addEventListener("click", function () { lang = "en"; render(); });
  document.getElementById("lang-ru").addEventListener("click", function () { lang = "ru"; render(); });
  function failed() {
    var root = document.getElementById("form");
    root.textContent = "";
    root.appendChild(el("p", { class: "error", text: "The form could not load. Please reload the page or try again later. / " +
                                                     "Форма не загрузилась. Обновите страницу или попробуйте позже." }));
  }
  function concat(a, b, c) {
    var out = new Uint8Array(a.byteLength + b.byteLength + c.byteLength);
    out.set(new Uint8Array(a), 0); out.set(new Uint8Array(b), a.byteLength); out.set(new Uint8Array(c), a.byteLength + b.byteLength);
    return out.buffer;
  }
  fetch(cfg.form || "form_v1.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); })
    .then(function (buf) {
      raw = buf;
      form = JSON.parse(new TextDecoder().decode(buf));
      if (!form.section1_remote) return crypto.subtle.digest("SHA-256", buf);
      // Section 1 (Face Reality's text) comes from the bot's Apps Script, never from this public site
      return fetch(cfg.endpoint + "?s1=" + encodeURIComponent(form.section1_remote), { credentials: "omit", redirect: "follow" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
        .then(function (text) {
          form.section1 = JSON.parse(text);
          var s1 = new TextEncoder().encode(text).buffer, sep = new TextEncoder().encode("\n--section1--\n").buffer;
          return crypto.subtle.digest("SHA-256", concat(buf, sep, s1));
        });
    })
    .then(function (digest) { version = "v" + form.number + "-" + hex(digest).slice(0, 8); render(); })
    .catch(failed);
})();
