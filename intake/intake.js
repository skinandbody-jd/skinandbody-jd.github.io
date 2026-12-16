// Skin Assistant — acne intake form page (2026-12-14). No cookies, no storage, no third-party code.
// The personal code is read from the part after "#" (never sent to GitHub). The answers are ENCRYPTED here, in the
// browser, with the bot's public key (ECDH P-256 + HKDF-SHA256 + AES-256-GCM) before they leave the phone; the
// Apps Script and its Google Sheet only ever see ciphertext. Only the bot on Julia's Mac can open them.
(function () {
  "use strict";
  var cfg = window.SKIN_INTAKE || {};
  var token = (location.hash || "").replace(/^#/, "");
  var form = null, version = null, lang = null;
  var answers = {}, privacy = false, sent = false, tried = false;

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
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function b64(buf) {
    var s = "", bytes = new Uint8Array(buf);
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(text) {
    var s = atob(text), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function questions() {
    var out = [];
    form.sections.forEach(function (s) { s.questions.forEach(function (q) { out.push(q); }); });
    return out;
  }
  function chosen(q) {
    var v = answers[q.id];
    return v ? (Array.isArray(v) ? v : [v]) : [];
  }
  function answered(q) {
    var v = answers[q.id];
    if (q.type === "phone") return (v || "").replace(/\D/g, "").length >= 7;
    if (q.type === "date") return /^(19|20)\d\d-\d\d-\d\d$/.test(v || "");
    return Array.isArray(v) ? v.length > 0 : !!(v && String(v).trim());
  }
  function missing() {
    return questions().filter(function (q) { return q.required && !answered(q); }).map(function (q) { return q.id; });
  }

  // ---- start: the client picks the language
  function start() {
    var root = document.getElementById("form");
    root.textContent = "";
    document.getElementById("lang-switch").hidden = true;
    if (!/^[A-Za-z0-9_-]{22}$/.test(token)) {
      root.appendChild(el("p", { class: "error", text: form.en.errors.link + " / " + form.ru.errors.link }));
      return;
    }
    var box = el("div", { class: "start" });
    box.appendChild(el("h1", { text: form.en.title }));
    box.appendChild(el("p", { class: "business", text: form.business.name }));
    box.appendChild(el("p", { text: form.en.choose + " · " + form.ru.choose }));
    [["en", "English"], ["ru", "Русский"]].forEach(function (pair) {
      var b = el("button", { type: "button", id: "start-" + pair[0], text: pair[1] });
      b.addEventListener("click", function () { lang = pair[0]; render(); window.scrollTo(0, 0); });
      box.appendChild(b);
    });
    root.appendChild(box);
  }

  // ---- one question
  function questionNode(q, t, miss) {
    var wrap = el("div", { id: "q-" + q.id, class: miss.indexOf(q.id) >= 0 ? "missing" : "" });
    var title = el("p", { class: "q" }, [document.createTextNode(q.n + ". " + q[lang])]);
    if (q.required) title.appendChild(el("span", { class: "req", text: " *" }));
    wrap.appendChild(title);
    if (q.type === "text" || q.type === "date" || q.type === "phone") {
      var input = q.long ? el("textarea", { maxlength: "1000" }) :
        el("input", { type: q.type === "phone" ? "tel" : q.type === "date" ? "date" : "text",
                      maxlength: q.id === "name" ? "80" : "1000" });
      if (q.autocomplete) input.setAttribute("autocomplete", q.autocomplete);
      if (q.type === "phone") input.setAttribute("autocomplete", "tel");
      if (q.type === "date") { input.setAttribute("max", new Date().toISOString().slice(0, 10)); input.setAttribute("min", "1900-01-01"); }
      input.setAttribute("aria-label", q[lang]);
      input.value = answers[q.id] || "";
      input.addEventListener("input", function () { answers[q.id] = input.value; });
      wrap.appendChild(el("div", { class: "field" }, [input]));
      return wrap;
    }
    var box = el("fieldset");
    var multi = q.type === "multi";
    q.options.forEach(function (o) {
      var input = el("input", { type: multi ? "checkbox" : "radio", name: "q-" + q.id, value: o.k });
      input.checked = chosen(q).indexOf(o.k) >= 0;
      input.addEventListener("change", function () {
        if (!multi) answers[q.id] = o.k;
        else {
          var now = chosen(q).filter(function (k) { return k !== o.k; });
          if (input.checked) {
            // «Ничего из перечисленного» / «Нет» unticks the others; any other answer unticks them
            if (o.exclusive) now = [];
            else now = now.filter(function (k) { return !q.options.some(function (x) { return x.k === k && x.exclusive; }); });
            now.push(o.k);
          }
          answers[q.id] = now;
        }
        render(true);
      });
      box.appendChild(el("label", { class: "opt" }, [input, el("span", { text: o[lang] })]));
      if (o.other && chosen(q).indexOf(o.k) >= 0) {           // «Другое» opens a short text field
        var other = el("input", { type: "text", class: "more", maxlength: "300", placeholder: t.other });
        other.setAttribute("aria-label", t.other);
        other.value = answers[q.id + "__other"] || "";
        other.addEventListener("input", function () { answers[q.id + "__other"] = other.value; });
        box.appendChild(other);
      }
    });
    wrap.appendChild(box);
    var f = q.followup;
    if (f && chosen(q).some(function (k) { return f.when.indexOf(k) >= 0; })) {   // «Если да, укажите…»
      var more = el("textarea", { maxlength: "1000" });
      more.setAttribute("aria-label", f[lang]);
      more.value = answers[q.id + "__more"] || "";
      more.addEventListener("input", function () { answers[q.id + "__more"] = more.value; });
      wrap.appendChild(el("div", { class: "followup" }, [el("label", { text: f[lang] }), more]));
    }
    return wrap;
  }

  var button, errorBox;
  function render(keepScroll) {
    var y = window.scrollY;
    var t = form[lang], root = document.getElementById("form");
    document.documentElement.lang = lang;
    document.getElementById("lang-switch").hidden = false;
    document.getElementById("lang-en").setAttribute("aria-pressed", lang === "en");
    document.getElementById("lang-ru").setAttribute("aria-pressed", lang === "ru");
    var draft = document.getElementById("draft");
    draft.hidden = !cfg.draft;
    draft.textContent = t.draft;
    root.textContent = "";
    if (sent) { root.appendChild(el("p", { class: "thanks", text: t.thanks })); return; }
    root.appendChild(el("h1", { text: t.title }));
    root.appendChild(el("p", { class: "business", text: form.business.name }));
    root.appendChild(el("p", { text: t.intro }));
    var p = el("div", { class: "privacy" + (tried && !privacy ? " missing" : "") });
    p.appendChild(el("h2", { text: t.privacy_heading }));
    p.appendChild(el("p", { text: t.privacy }));
    var box = el("input", { type: "checkbox", id: "privacy" });
    box.checked = privacy;
    box.addEventListener("change", function () { privacy = box.checked; });
    p.appendChild(el("label", { class: "opt" }, [box, el("span", { text: t.privacy_box + " *" })]));
    root.appendChild(p);
    root.appendChild(el("p", { class: "hint", text: t.required }));
    var miss = tried ? missing() : [];
    form.sections.forEach(function (s) {
      root.appendChild(el("h2", { class: "section", text: s.num + ". " + s[lang] }));
      s.questions.forEach(function (q) { root.appendChild(questionNode(q, t, miss)); });
    });
    button = el("button", { type: "button", class: "submit", text: t.button });
    button.addEventListener("click", submit);
    errorBox = el("p", { class: "error", role: "alert" });
    root.appendChild(button);
    root.appendChild(errorBox);
    if (keepScroll) window.scrollTo(0, y);
  }

  function encrypt(plain) {
    var subtle = window.crypto && window.crypto.subtle;
    if (!subtle || !cfg.publicKey) return Promise.reject(new Error("crypto"));
    var enc = new TextEncoder(), iv = window.crypto.getRandomValues(new Uint8Array(12)), eph, bot;
    return subtle.importKey("raw", unb64(cfg.publicKey), { name: "ECDH", namedCurve: "P-256" }, false, [])
      .then(function (k) { bot = k; return subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]); })
      .then(function (pair) { eph = pair; return subtle.deriveBits({ name: "ECDH", public: bot }, pair.privateKey, 256); })
      .then(function (bits) { return subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]); })
      .then(function (ikm) {
        return subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("skin-intake-v1"),
                                  info: enc.encode("acne intake answers") }, ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
      })
      .then(function (key) {
        return subtle.digest("SHA-256", enc.encode(token)).then(function (sha) {
          return subtle.encrypt({ name: "AES-GCM", iv: iv, additionalData: enc.encode("skin-intake|" + version + "|" + hex(sha)) },
                                key, enc.encode(plain));
        });
      })
      .then(function (ct) {
        return subtle.exportKey("raw", eph.publicKey).then(function (epk) { return { epk: b64(epk), iv: b64(iv), ct: b64(ct) }; });
      });
  }

  function submit() {
    var t = form[lang];
    tried = true;
    if (!privacy || missing().length) {
      render(true);
      errorBox.textContent = t.errors.fill;
      var first = !privacy ? document.getElementById("privacy") : document.getElementById("q-" + missing()[0]);
      if (first && first.scrollIntoView) first.scrollIntoView({ block: "center" });
      return;
    }
    if (!cfg.endpoint) { errorBox.textContent = t.errors.send; return; }
    button.disabled = true;
    button.textContent = t.sending;
    errorBox.textContent = "";
    var plain = JSON.stringify({ v: version, lang: lang, privacy: true, answers: answers });
    encrypt(plain).then(function (sealed) {
      if (sealed.ct.length > 49000) throw new Error("size");
      var body = JSON.stringify({ t: token, v: version, epk: sealed.epk, iv: sealed.iv, ct: sealed.ct });
      return fetch(cfg.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body,
                                   redirect: "follow", credentials: "omit", referrerPolicy: "no-referrer" })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.ok) { sent = true; answers = {}; history.replaceState(null, "", location.pathname); render(); window.scrollTo(0, 0); }
          else { errorBox.textContent = res && res.error === "later" ? t.errors.later : t.errors.send; button.disabled = false; button.textContent = t.button; }
        });
    }).catch(function (err) {
      errorBox.textContent = err && err.message === "crypto" ? t.errors.browser : t.errors.send;
      button.disabled = false;
      button.textContent = t.button;
    });
  }

  document.getElementById("lang-en").addEventListener("click", function () { lang = "en"; render(true); });
  document.getElementById("lang-ru").addEventListener("click", function () { lang = "ru"; render(true); });
  if (cfg.test) window.SKIN_INTAKE_TEST = { encrypt: function (plain) { return encrypt(plain); },
                                           version: function () { return version; } };   // local test runs only
  fetch(cfg.form || "form_v1.json", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); })
    .then(function (buf) {
      form = JSON.parse(new TextDecoder().decode(buf));
      return crypto.subtle.digest("SHA-256", buf);
    })
    .then(function (digest) { version = "v" + form.number + "-" + hex(digest).slice(0, 8); start(); })
    .catch(function () {
      var root = document.getElementById("form");
      root.textContent = "";
      root.appendChild(el("p", { class: "error", text: "The form could not load. Please reload the page. / " +
                                                       "Анкета не загрузилась. Обновите страницу." }));
    });
})();
