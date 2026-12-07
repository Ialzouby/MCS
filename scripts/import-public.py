"""Import the public MCS snapshot into an offline preview. Uses no network."""

import argparse
import csv
import gzip
import hashlib
import html
import json
import re
import shutil
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent.parent
ORIGIN = "https://muslimcancersupport.org"
ROUTES = {
    "/": "home",
    "/about-us": "about-us",
    "/resource-library": "resource-library",
    "/cancer-specific-resources": "cancer-specific-resources",
    "/community-resources-and-experts": "community-resources-and-experts",
    "/ramadan": "ramadan",
    "/blog": "blog",
    "/blog/jobs-not-finished": "jobs-not-finished",
    "/contact-us": "contact-us",
    "/donate": "donate",
    "/get-involved": "get-involved",
    "/initiatives": "initiatives",
}
for category in (
    "mental-health-emotional-support spiritual-care-muslim-support community-companionship "
    "financial-insurance-legal-help transportation-lodging-daily-needs caregivers-children-families "
    "fertility-family-building cancer-navigation-treatment-support survivorship palliative-care-grief "
    "north-carolina-triangle"
).split():
    ROUTES[f"/resources/{category}"] = category

REDIRECTS = {
    "/home": "/",
    "/resources": "/resource-library",
    "/mental-health-resources": "/resources/mental-health-emotional-support",
}
DOWNLOADS = {
    "TOP-5-CANCERS-V77.pdf": "five-common-cancers.pdf",
    "skin-cancer-brochure.pdf": "skin-cancer.pdf",
    "Cervical-Screening-for-w_-updated-QR-code.pdf": "cervical-screening.pdf",
    "Colorectal-screening.pdf": "colorectal-screening.pdf",
    "Chronic-Lymphocytic-Leukemiapdf.png": "chronic-lymphocytic-leukemia.png",
}
BRAND = {
    "header-wordmark.png": "wordmark.webp",
    "footer-arabic-art.png": "quran-55-60.webp",
    "PlusJakartaSans-Medium.ttf": "plus-jakarta-sans-medium.ttf",
    "site-favicon.ico": "favicon.ico",
}
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
OMIT = set("script style noscript iframe form button input svg template img video audio nav".split())
DISPLAY = set("p h2 h3 h4 h5 ul ol li blockquote strong em br a table thead tbody tr th td".split())
STOP_HEADINGS = {"ready to get involved?", "subscribe to our newsletter.", "questions or concerns?"}


@dataclass
class Element:
    tag: str
    attrs: dict = field(default_factory=dict)
    children: list = field(default_factory=list)

    def descendants(self):
        for child in self.children:
            if isinstance(child, Element):
                yield child
                yield from child.descendants()

    def text(self):
        if self.tag in OMIT:
            return ""
        return "".join(child if isinstance(child, str) else child.text() for child in self.children)


class SnapshotParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Element("document")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Element(tag, dict(attrs))
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                break

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_data(self, value):
        self.stack[-1].children.append(value)


def compact(text):
    return " ".join(text.split())


def safe_link(value):
    value = (value or "").strip()
    if not value or any(ord(char) < 32 for char in value) or "\\" in value:
        return ""
    url = urlsplit(value)
    if url.scheme not in {"", "https", "http", "mailto", "tel", "sms"}:
        return ""
    if url.scheme == "tel" and url.path == "988":
        return "tel:988?oai_link_source=model_response_hotline"
    if value.startswith("#"):
        return value
    if url.netloc in {"", "muslimcancersupport.org", "www.muslimcancersupport.org"} and url.path.startswith("/"):
        if url.path.startswith("/s/") and unquote(url.path[3:]) in DOWNLOADS:
            return "/downloads/" + DOWNLOADS[unquote(url.path[3:])]
        slug = url.path.rstrip("/") or "/"
        slug = REDIRECTS.get(slug, slug)
        if slug in ROUTES:
            return slug + ("#" + url.fragment if url.fragment else "")
        return ORIGIN + url.path + ("?" + url.query if url.query else "")
    if value.startswith("//"):
        return "https:" + value
    return value if url.scheme else ""


def render(node):
    if isinstance(node, str):
        return html.escape(re.sub(r"\s+", " ", node), quote=False)
    if node.tag in OMIT or node.tag == "h1" or node.attrs.get("aria-hidden") == "true":
        return ""
    classes = (node.attrs.get("class") or "").split()
    if any(name.startswith(("newsletter-", "form-wrapper", "sqs-block-spacer", "sqs-block-image")) for name in classes):
        return ""
    if node.tag == "br":
        return "<br>"
    children = "".join(render(child) for child in node.children)
    if not children.strip():
        return children
    anchor = node.attrs.get("id")
    safe_anchor = anchor if anchor and re.fullmatch(r"[\w-]+", anchor) else None
    if node.tag not in DISPLAY:
        return f'<section id="{safe_anchor}">{children.strip()}</section>' if safe_anchor and node.tag == "section" else children
    attributes = ""
    if node.tag == "a":
        link = safe_link(node.attrs.get("href"))
        if not link:
            return children
        attributes = f' href="{html.escape(link, quote=True)}"'
    if safe_anchor:
        attributes += f' id="{safe_anchor}"'
    return f"<{node.tag}{attributes}>{children.strip()}</{node.tag}>"


def body_blocks(main):
    children = [child for child in main.children if isinstance(child, Element)]
    if len(children) == 1 and children[0].tag in {"article", "div"}:
        return body_blocks(children[0])
    for child in children:
        headings = [compact(node.text()).lower() for node in child.descendants() if node.tag in {"h2", "h3"}]
        if any(heading in STOP_HEADINGS for heading in headings):
            break
        yield child


def parse(data, route):
    parser = SnapshotParser()
    parser.feed(data.decode("utf-8", errors="replace"))
    main = next(node for node in parser.root.descendants() if node.tag == "main")
    shaped = next((node for node in main.descendants() if node.tag == "main"), main)
    if route == "/blog/jobs-not-finished":
        shaped = next((node for node in main.descendants() if "blog-item-content" in (node.attrs.get("class") or "").split()), main)
    heading = next((compact(node.text()) for node in main.descendants() if node.tag == "h1" and compact(node.text())), "")
    if route == "/blog/jobs-not-finished":
        heading = "World Cancer Day 2026 “Job’s Not Finished”"
    if route == "/":
        heading = "Bringing care to Muslim cancer patients"
    sections = [node for node in shaped.descendants() if node.tag == "section" and node.attrs.get("data-section-id")]
    if route == "/blog/jobs-not-finished":
        content = render(shaped)
    elif shaped is main and sections:
        sections = [section for section in sections if not any(
            compact(node.text()).lower() in STOP_HEADINGS
            for node in section.descendants() if node.tag == "h2"
        )]
        content = "".join(render(section) for section in sections)
    else:
        content = "".join(render(node) for node in body_blocks(shaped))
    return {"title": heading, "html": content.strip()}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write_csv(path, headings, rows):
    with path.open("w", newline="", encoding="utf-8") as output:
        writer = csv.writer(output)
        writer.writerow(headings)
        writer.writerows(rows)


def main():
    command = argparse.ArgumentParser(description=__doc__)
    command.add_argument("source", type=Path, help="Directory of saved public HTML and original assets")
    command.add_argument("--captured", required=True, help="Source capture date or timestamp")
    args = command.parse_args()
    source = args.source
    migration = ROOT / "migration"
    archive = migration / "source"
    for directory in (archive, ROOT / "content", ROOT / "public" / "brand", ROOT / "public" / "downloads"):
        directory.mkdir(parents=True, exist_ok=True)
    pages, rows, assets, exceptions = {}, [], [], []

    for route, filename in ROUTES.items():
        saved = source / f"{filename}.html"
        if not saved.is_file():
            rows.append([ORIGIN + route, args.captured, "", route, "missing snapshot"])
            exceptions.append(f"- `{route}` needs a public HTML snapshot.")
            continue
        data = saved.read_bytes()
        (archive / f"{filename}.html.gz").write_bytes(gzip.compress(data, mtime=0))
        page = parse(data, route)
        pages[route] = {"title": page["title"], "html": page["html"], "source": ORIGIN + route}
        rows.append([ORIGIN + route, args.captured, digest(data), route, "preview / owner review"])

    site_index = source / "sitemap.xml.html"
    if site_index.is_file():
        shutil.copyfile(site_index, archive / "sitemap.xml")
        for item in ET.parse(site_index).findall(".//{*}url"):
            url = item.findtext("{*}loc")
            route = urlsplit(url).path
            if route not in ROUTES and route not in REDIRECTS:
                rows.append([url, args.captured, "", "", "legacy or draft / owner review"])
                exceptions.append(f"- `{route}` appears in the sitemap and needs a publication or redirect decision.")

    if (source / "shop.html").is_file():
        rows.append(["https://www.bonfire.com/store/muslim-cancer-support-store/", args.captured, "", "", "external shop / confirm destination"])

    for section, items in (("brand", BRAND), ("downloads", DOWNLOADS)):
        for original, destination in items.items():
            filename = "cll-linked-asset" if destination == "chronic-lymphocytic-leukemia.png" else original
            saved = source / filename
            if not saved.is_file():
                exceptions.append(f"- `{original}` needs an original file.")
                continue
            data = saved.read_bytes()
            signature = {".pdf": b"%PDF-", ".png": b"\x89PNG", ".webp": b"RIFF"}.get(Path(destination).suffix)
            if signature and not data.startswith(signature):
                exceptions.append(f"- `{original}` has an unexpected file type and needs review.")
                continue
            shutil.copyfile(saved, ROOT / "public" / section / destination)
            assets.append([original, f"/{section}/{destination}", digest(data), "preview / owner review"])

    (ROOT / "content" / "public-pages.json").write_text(json.dumps(pages, ensure_ascii=False, indent=2) + "\n")
    write_csv(migration / "content-inventory.csv", ["source_url", "capture_date", "sha256", "preview_route", "status"], rows)
    write_csv(migration / "redirect-map.csv", ["source_path", "preview_path"], REDIRECTS.items())
    write_csv(migration / "assets.csv", ["source_filename", "public_path", "sha256", "status"], assets)
    exceptions.extend([
        "- The review uses public snapshots captured during planning. Reconcile current pages and URLs before release.",
        "- Use the existing contact, newsletter, community and donation destinations during review. Confirm the production integrations with the owner.",
        "- Confirm rights and permissions for source copy, brand files, downloads, team imagery and the blog before public cutover. Legacy stock and uncaptured team images are omitted from this preview.",
        "- Chronic lymphocytic leukemia is supplied by the public source as a PNG. Review an accessible text version before release.",
    ])
    (migration / "exceptions.md").write_text("# Public migration exceptions\n\n" + "\n".join(exceptions) + "\n")
    print(f"Imported {len(pages)} public pages, {len(assets)} assets and {len(REDIRECTS)} redirects")


if __name__ == "__main__":
    main()
