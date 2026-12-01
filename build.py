#!/usr/bin/env python3
"""Собирает статический сайт gaz-04.ru из src/ в public/.

Запуск:  python build.py
Результат — готовые HTML-файлы в public/ (их и заливать на хостинг).

Синтаксис шаблонов (намеренно минимальный):
  <!--meta {...json...}-->            — в начале страницы: title, description, out, nav
  <!--@имя key="значение" ...-->      — вставить src/partials/имя.html, подставив {{key}}
  {{site.поле}}                       — значения из SITE ниже (телефоны, реквизиты)
  {{page.поле}}                       — значения из meta страницы
"""
import json
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # Windows-консоль и кириллица

ROOT = Path(__file__).parent
SRC = ROOT / "src"
OUT = ROOT / "public"

SITE = {
    "domain": "https://gaz-04.ru",
    "phone": "+7 (812) 932-29-04",
    "phone_href": "tel:+78129322904",
    "phone2": "+7 (964) 376-50-00",
    "phone2_href": "tel:+79643765000",
    "phone3": "+7 (905) 897-05-90",
    "phone3_href": "tel:+79058970590",
    "phone4": "+7 (921) 429-71-00",
    "phone4_href": "tel:+79214297100",
    "max_phone": "+7 (921) 429-71-00",
    "max_url": "https://max.ru/u/f9LHodD0cOL-ADdIPEgkfb0RyJCICH8PiuDy9yi5JdsjqxK_ejoIT7-MQuQ",
    "email": "info@gaz-04.ru",
    "hours": "Пн–Пт, 10:00–19:00",
    "office": "г. Санкт-Петербург, ул. Лифляндская, д. 6, к. 6, лит. С, пом. 1-Н, офис 612",
    "org_full": "Общество с ограниченной ответственностью «ГАЗ-04»",
    "org_short": "ООО «ГАЗ-04»",
    "inn": "7802966472",
    "kpp": "784001001",
    "ogrn": "1257800066920",
    # TODO: сверить с выпиской ЕГРЮЛ (в ТЗ упоминается «пом. 1-Н»)
    "legal_address": "190020, г. Санкт-Петербург, ул. Лифляндская, д. 6, помещ. 1-Н",
    "policy_url": "/privacy-policy/",
    "policy_title": "Политика в отношении обработки персональных данных",
    "consent_url": "/soglasie-na-obrabotku-personalnyh-dannyh/",
    "consent_title": "Согласие на обработку персональных данных",
    # Дата редакции документов. Меняете текст Политики/Согласия — меняйте дату
    # здесь И в public/api/config.php (CONSENT_VERSION), она пишется в журнал согласий.
    "legal_version": "28.11.2026",
    "consent_version": "28.11.2026",
    "metrika_id": "103531852",
    "year": "2026",
}

INCLUDE = re.compile(r"<!--@([\w-]+)((?:\s+[\w-]+=\"[^\"]*\")*)\s*-->")
ATTR = re.compile(r'([\w-]+)="([^"]*)"')
VAR = re.compile(r"\{\{\s*([\w.]+)\s*\}\}")
META = re.compile(r"<!--meta\s+(\{.*?\})\s*-->", re.S)


def render(text: str, ctx: dict, depth: int = 0) -> str:
    if depth > 8:
        raise RuntimeError("слишком глубокая вложенность partials")

    def inc(m):
        name, raw = m.group(1), m.group(2)
        args = dict(ATTR.findall(raw))
        part = (SRC / "partials" / f"{name}.html").read_text(encoding="utf-8")
        return render(part, {**ctx, **args}, depth + 1)

    # {{x}} внутри самих <!--@...--> подставляем сразу (если значение известно):
    # так можно писать <!--@svc-{{a}}--> — какая карточка, решает страница
    def pre(m):
        return VAR.sub(lambda v: str(ctx[v.group(1)]) if v.group(1) in ctx else v.group(0), m.group(0))

    text = re.sub(r"<!--@.*?-->", pre, text)
    text = INCLUDE.sub(inc, text)

    def var(m):
        key = m.group(1)
        if key.startswith("site."):
            val = SITE.get(key[5:])
        elif key.startswith("page."):
            val = ctx.get("page", {}).get(key[5:])
        else:
            val = ctx.get(key)
        if val is None:
            raise KeyError(f"нет значения для {{{{{key}}}}}")
        return str(val)

    return VAR.sub(var, text)


def main():
    pages = sorted((SRC / "pages").glob("*.html"))
    layout = (SRC / "layout.html").read_text(encoding="utf-8")
    built = []
    for p in pages:
        raw = p.read_text(encoding="utf-8")
        m = META.search(raw)
        meta = json.loads(m.group(1))
        body = raw[m.end():]
        nav = meta.get("nav", "")
        ctx = {
            "page": meta,
            **{f"nav_{k}": ' aria-current="page"' if k == nav else "" for k in
               ("home", "subsidy", "house", "business", "docs")},
        }
        html = render(layout.replace("{{content}}", body), ctx)
        out = OUT / meta["out"]
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(html, encoding="utf-8")
        built.append(meta)
        print("  ", meta["out"])

    # sitemap.xml — только индексируемые страницы
    urls = [m for m in built if not m.get("noindex")]
    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for m in urls:
        path = "/" + m["out"].removesuffix("index.html")
        xml.append(f"  <url><loc>{SITE['domain']}{path}</loc></url>")
    xml.append("</urlset>")
    (OUT / "sitemap.xml").write_text("\n".join(xml) + "\n", encoding="utf-8")
    print(f"Готово: {len(built)} страниц → public/")


def build_pages_demo(base: str, dest: Path):
    """Копия public/ для показа на GitHub Pages (адрес вида /gaz-04-site/).

    Все ссылки от корня «/...» получают префикс base, страницы закрыты от
    поисковиков (это демо, а не боевой сайт), PHP и служебное не копируются.
    Формы на Pages не работают — там нет PHP.
    """
    import shutil

    base = "/" + base.strip("/")
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(OUT, dest, ignore=shutil.ignore_patterns("api", "data", ".htaccess"))

    attr = re.compile(r'((?:href|src|data-src|action)=")/(?!/)')
    for f in dest.rglob("*"):
        if f.suffix == ".html":
            t = f.read_text(encoding="utf-8")
            t = attr.sub(rf"\1{base}/", t)
            t = t.replace('content="index, follow"', 'content="noindex, nofollow"')
            f.write_text(t, encoding="utf-8")
        elif f.suffix == ".css":
            t = f.read_text(encoding="utf-8")
            f.write_text(re.sub(r'url\("/(?!/)', f'url("{base}/', t), encoding="utf-8")
        elif f.suffix == ".js":
            t = f.read_text(encoding="utf-8")
            t = t.replace('"/spasibo-za-zayavku/"', f'"{base}/spasibo-za-zayavku/"')
            t = t.replace('"/assets/', f'"{base}/assets/')
            f.write_text(t, encoding="utf-8")
    (dest / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
    (dest / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Демо для Pages: {dest} (base={base})")


if __name__ == "__main__":
    main()
    # python build.py --pages /gaz-04-site  → дополнительно собирает _site/ для GitHub Pages
    if "--pages" in sys.argv:
        build_pages_demo(sys.argv[sys.argv.index("--pages") + 1], ROOT / "_site")
