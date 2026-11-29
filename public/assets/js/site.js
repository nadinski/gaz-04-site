/* ГАЗ-04 — скрипты сайта. Без библиотек и внешних CDN. */
(function () {
  "use strict";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var THANKS_URL = "/spasibo-za-zayavku/";

  /* ---------- Мобильное меню ---------- */
  var burger = $(".burger"), nav = $("#nav");
  if (burger && nav) {
    burger.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    $$("a", nav).forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("is-open");
        burger.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ---------- Модальные окна ---------- */
  function openModal(id) {
    var d = document.getElementById(id);
    if (!d) return null;
    if (d.open) return d;
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
    return d;
  }
  $$("[data-modal]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      if (e.target.closest("a")) return; // ссылки внутри карточки работают как ссылки
      var d = openModal("modal-" + btn.getAttribute("data-modal"));
      var name = btn.getAttribute("data-form-name");
      if (d && name) { var f = $("input[name=form_name]", d); if (f) f.value = name; }
      var first = d && $("input[name=name]", d);
      if (first) setTimeout(function () { first.focus(); }, 50);
    });
  });
  $$("dialog").forEach(function (d) {
    d.addEventListener("click", function (e) {
      if (e.target === d || e.target.closest("[data-close]")) d.close();
    });
  });

  // МАКС: на компьютере показываем QR-код, на телефоне сразу открываем чат
  var isDesktop = window.matchMedia("(min-width: 1021px) and (hover: hover)");
  $$("[data-max]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (isDesktop.matches && document.getElementById("modal-max")) {
        e.preventDefault();
        openModal("modal-max");
      }
    });
  });

  /* ---------- Видео на первом экране ---------- */
  var bgv = $("[data-bg-video]");
  if (bgv && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { bgv.autoplay = false; bgv.pause(); }

  /* ---------- Карусель проектов ---------- */
  $$("[data-carousel]").forEach(function (car) {
    var sec = car.closest("section");
    var prevB = $("[data-car-prev]", sec), nextB = $("[data-car-next]", sec);
    function step() { var a = car.firstElementChild; return a ? a.getBoundingClientRect().width + 14 : car.clientWidth; }
    function upd() {
      if (!prevB) return;
      prevB.disabled = car.scrollLeft < 4;
      nextB.disabled = car.scrollLeft + car.clientWidth >= car.scrollWidth - 4;
    }
    if (prevB) prevB.addEventListener("click", function () { car.scrollBy({ left: -step(), behavior: "smooth" }); });
    if (nextB) nextB.addEventListener("click", function () { car.scrollBy({ left: step(), behavior: "smooth" }); });
    car.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); car.scrollBy({ left: step(), behavior: "smooth" }); }
      if (e.key === "ArrowLeft") { e.preventDefault(); car.scrollBy({ left: -step(), behavior: "smooth" }); }
    });
    car.addEventListener("scroll", upd, { passive: true });
    window.addEventListener("resize", upd);
    upd();
  });

  /* ---------- Виджеты Яндекса (карты, отзывы) ----------
     Ставят cookie Яндекса, поэтому грузятся автоматически только после «Принять».
     Без согласия — заглушка с кнопкой «Показать» (загрузка по клику, ТЗ п. 4.2.4). */
  var embeds = $$("[data-embed]");
  function loadEmbed(box) {
    var f = $("iframe[data-src]", box);
    if (f) { f.src = f.dataset.src; delete f.dataset.src; }
    box.classList.add("is-loaded");
  }
  embeds.forEach(function (box) {
    var b = $("[data-embed-load]", box);
    if (b) b.addEventListener("click", function () { loadEmbed(box); });
  });
  var embedIO = null;
  function autoLoadEmbeds() {
    if (!("IntersectionObserver" in window)) { embeds.forEach(loadEmbed); return; }
    embedIO = embedIO || new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { loadEmbed(en.target); embedIO.unobserve(en.target); } });
    }, { rootMargin: "400px" });
    embeds.forEach(function (box) { embedIO.observe(box); });
  }

  /* ---------- Лайтбокс галереи ---------- */
  $$("[data-lightbox]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      var box = document.createElement("div");
      box.className = "lb";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.innerHTML = '<img alt=""><button type="button" aria-label="Закрыть"><svg class="ic" aria-hidden="true"><use href="/assets/img/icons.svg#close"/></svg></button>';
      var img = $("img", box); img.src = a.href; img.alt = ($("img", a) || {}).alt || "";
      function close() { box.remove(); document.removeEventListener("keydown", esc); a.focus(); }
      function esc(ev) { if (ev.key === "Escape") close(); }
      box.addEventListener("click", function (ev) { if (ev.target !== img) close(); });
      document.addEventListener("keydown", esc);
      document.body.appendChild(box);
      $("button", box).focus();
    });
  });

  /* ---------- Маска телефона ---------- */
  function formatPhone(v) {
    var d = v.replace(/\D/g, "");
    if (!d) return "";
    if (d[0] === "8") d = "7" + d.slice(1);
    if (d[0] !== "7") d = "7" + d;
    d = d.slice(0, 11);
    var out = "+7";
    if (d.length > 1) out += " (" + d.slice(1, 4);
    if (d.length >= 4) out += ")";
    if (d.length > 4) out += " " + d.slice(4, 7);
    if (d.length > 7) out += "-" + d.slice(7, 9);
    if (d.length > 9) out += "-" + d.slice(9, 11);
    return out;
  }
  function phoneOk(v) { return v.replace(/\D/g, "").length === 11; }
  $$("input[type=tel]").forEach(function (i) {
    i.addEventListener("input", function () { i.value = formatPhone(i.value); });
    i.addEventListener("focus", function () { if (!i.value) i.value = "+7 ("; });
    i.addEventListener("blur", function () { if (i.value.replace(/\D/g, "").length <= 1) i.value = ""; });
  });

  /* ---------- Отправка заявок ---------- */
  var loadedAt = Date.now();
  $$("input[name=ts]").forEach(function (i) { i.value = String(Math.floor(loadedAt / 1000)); });

  function showErr(form, msg) {
    var el = $(".lead__err", form);
    if (el) { el.textContent = msg; el.hidden = !msg; }
  }
  function validateContact(form) {
    var name = $("input[name=name]", form), phone = $("input[name=phone]", form),
        consent = $("input[name=pdn_consent]", form);
    [name, phone].forEach(function (i) { i.classList.remove("is-invalid"); });
    consent.closest(".chk").classList.remove("is-invalid");
    if (!name.value.trim()) { name.classList.add("is-invalid"); name.focus(); return "Укажите, как к вам обращаться."; }
    if (!phoneOk(phone.value)) { phone.classList.add("is-invalid"); phone.focus(); return "Укажите номер телефона полностью: +7 и 10 цифр."; }
    if (!consent.checked) { consent.closest(".chk").classList.add("is-invalid"); consent.focus(); return "Без согласия на обработку персональных данных мы не можем принять заявку. Отметьте галочку."; }
    return "";
  }
  function send(form, btn) {
    var data = new FormData(form);
    data.append("page_url", location.href.split("#")[0]);
    var label = btn.innerHTML;
    btn.disabled = true; btn.textContent = "Отправляем…";
    return fetch(form.getAttribute("action"), { method: "POST", body: data, headers: { "Accept": "application/json" } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { j.status = r.status; return j; }); })
      .then(function (j) {
        if (j.ok) {
          goal("lead");
          location.href = THANKS_URL;
          return;
        }
        throw new Error(j.error || "Не удалось отправить заявку. Позвоните нам: +7 (812) 932-29-04.");
      })
      .catch(function (e) {
        btn.disabled = false; btn.innerHTML = label;
        showErr(form, e && e.message && e.message !== "Failed to fetch" ? e.message : "Нет связи с сервером. Попробуйте ещё раз или позвоните: +7 (812) 932-29-04.");
      });
  }
  $$("form[data-lead]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = validateContact(form);
      showErr(form, msg);
      if (msg) return;
      send(form, $("button[type=submit]", form));
    });
    $$("input", form).forEach(function (i) {
      i.addEventListener("change", function () {
        i.classList.remove("is-invalid");
        var c = i.closest(".chk"); if (c) c.classList.remove("is-invalid");
      });
    });
  });

  /* ---------- Калькулятор ---------- */
  var calc = $("#calc");
  if (calc) {
    var steps = $$(".calc__step", calc), cur = 0,
        prev = $("[data-prev]", calc), next = $("[data-next]", calc),
        bar = $("[data-progress]", calc), num = $("[data-step-num]", calc);

    var stepCheck = [
      function () { return $("select[name=rayon]", calc).value ? "" : "Выберите район из списка."; },
      function () { return $("input[name=project]:checked", calc) ? "" : "Выберите, есть ли у вас проект."; },
      function () { return $$("#calc input[type=checkbox][name=stove]:checked, #calc input[type=checkbox][name=boiler]:checked").length ? "" : "Выберите хотя бы один вид оборудования."; },
      function () { return $("input[name=davl]:checked", calc) ? "" : "Укажите давление в точке подключения."; },
      function () { return validateContact(calc); }
    ];

    function total() {
      var rayon = parseFloat($("select[name=rayon]", calc).value) || 0;
      var project = parseFloat(($("input[name=project]:checked", calc) || {}).value) || 0;
      var obor = $$("#calc input[name=stove]:checked, #calc input[name=boiler]:checked").length * 6000;
      var davl = parseFloat(($("input[name=davl]:checked", calc) || {}).value) || 0;
      return Math.round((rayon + project + obor + davl) * 1.4);
    }
    function show(n) {
      cur = n;
      steps.forEach(function (s, i) { s.classList.toggle("is-active", i === n); });
      prev.hidden = n === 0;
      next.textContent = n === steps.length - 1 ? "Отправить расчёт" : "Далее";
      bar.style.width = ((n + 1) / steps.length * 100) + "%";
      num.textContent = n + 1;
      showErr(calc, "");
      if (n === steps.length - 1) {
        var t = total();
        $("[data-total]", calc).textContent = t.toLocaleString("ru-RU") + " ₽";
        $("input[name=calc_total]", calc).value = t;
        var sel = $("select[name=rayon]", calc);
        $("input[name=rayon_name]", calc).value = sel.options[sel.selectedIndex].text;
      }
    }
    function go() {
      var msg = stepCheck[cur]();
      showErr(calc, msg);
      if (msg) return;
      if (cur === steps.length - 1) { send(calc, next); return; }
      show(cur + 1);
      var legend = $("legend", steps[cur]);
      if (legend && window.innerWidth < 960) calc.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    next.addEventListener("click", go);
    prev.addEventListener("click", function () { if (cur > 0) show(cur - 1); });
    calc.addEventListener("submit", function (e) { e.preventDefault(); go(); });
    // авто-переход для одиночного выбора
    $$("select[name=rayon], input[name=project], input[name=davl]", calc).forEach(function (el) {
      el.addEventListener("change", function () { if (el.value !== "") setTimeout(go, 250); });
    });
    show(0);
  }

  /* ---------- Cookie и Яндекс.Метрика ----------
     Метрика НЕ загружается и не ставит cookie, пока посетитель не нажал «Принять».
     Выбор хранится в localStorage 12 месяцев. */
  var KEY = "gz_cookie_consent", YEAR = 365 * 24 * 3600 * 1000;
  var banner = $("#cookie");
  function readChoice() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || "null");
      if (c && c.ts && Date.now() - c.ts < YEAR) return c.v;
    } catch (e) {}
    return null;
  }
  function saveChoice(v) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: v, ts: Date.now() })); } catch (e) {}
  }
  var metrikaLoaded = false;
  function loadMetrika() {
    var id = window.GZ && window.GZ.metrika;
    if (!id || metrikaLoaded) return;
    metrikaLoaded = true;
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      k = e.createElement(t); a = e.getElementsByTagName(t)[0];
      k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
    window.ym(Number(id), "init", { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true });
  }
  function goal(name) { try { if (metrikaLoaded && window.ym) window.ym(Number(window.GZ.metrika), "reachGoal", name); } catch (e) {} }

  var choice = readChoice();
  if (choice === "all") { loadMetrika(); autoLoadEmbeds(); }
  else if (!choice && banner) banner.hidden = false;

  $$("[data-cookie]").forEach(function (b) {
    b.addEventListener("click", function () {
      var v = b.getAttribute("data-cookie");
      saveChoice(v);
      banner.hidden = true;
      if (v === "all") { loadMetrika(); autoLoadEmbeds(); }
      else if (metrikaLoaded) location.reload(); // отозвали согласие — перезагрузка без Метрики
    });
  });
  $$("[data-cookie-settings]").forEach(function (b) {
    b.addEventListener("click", function () { banner.hidden = false; $("[data-cookie]", banner).focus(); });
  });
})();
