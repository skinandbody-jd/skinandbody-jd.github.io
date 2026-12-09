// Skin Assistant consent page. No cookies, no storage, no third-party code. The personal code is read from the
// part after "#" (never sent to GitHub) and sent only with the signed answers to the bot's Apps Script web app.
(function () {
  "use strict";
  var cfg = window.SKIN_CONSENT || {};
  var token = (location.hash || "").replace(/^#/, "");
  var form = null, raw = null, version = null;
  var lang = /^ru\b/i.test(navigator.language || "") ? "ru" : "en";
  var state = { a: null, b: null, minor: false, name: "", guardian: "", sig: false, sent: false };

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
    if (bold) p.appendChild(el("strong", { text: bold + " " }));
    p.appendChild(document.createTextNode(rest));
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
  function ready() {
    return state.a && state.b && validName(state.name) && state.sig && (!state.minor || validName(state.guardian));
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
    root.appendChild(el("h2", { text: t.part_a.heading }));
    root.appendChild(el("p", { text: t.part_a.intro }));
    root.appendChild(el("ul", {}, t.part_a.bullets.map(function (b) { return el("li", {}, [pair(b[0], b[1])]); })));
    root.appendChild(el("fieldset", {}, ["agree", "disagree"].map(function (k) { return radio("a", k, t.part_a.options[k]); })));
    root.appendChild(el("h2", { text: t.part_b.heading }));
    root.appendChild(el("p", { text: t.part_b.intro }));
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
    var body = JSON.stringify({ t: token, v: version, lang: lang, a: state.a, b: state.b, name: state.name.trim(),
                                minor: state.minor, guardian: state.minor ? state.guardian.trim() : "", sig: true });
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
  fetch(cfg.form || "form_v1.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); })
    .then(function (buf) { raw = buf; form = JSON.parse(new TextDecoder().decode(buf)); return crypto.subtle.digest("SHA-256", buf); })
    .then(function (digest) { version = "v" + form.number + "-" + hex(digest).slice(0, 8); render(); })
    .catch(failed);
})();
