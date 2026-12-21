"""Parser deterministico (HTML / JSON-LD / URL / SHA-256) espelho do contrato Java (trava 11)."""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from html.parser import HTMLParser
from urllib.parse import urlsplit

from app.watcher.schemas import ParsedJobPosting

_WHITESPACE_RE = re.compile(r"\s+", re.UNICODE)
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")

_TRACKING_PARAMS = frozenset(
    {
        "fbclid",
        "gclid",
        "dclid",
        "msclkid",
        "yclid",
        "mc_cid",
        "mc_eid",
        "igshid",
        "si",
        "ref",
        "ref_src",
        "trk",
        "trackingid",
        "refid",
        "_hsenc",
        "_hsmi",
    }
)

_BLOCK_TAGS = frozenset(
    {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "header", "footer"}
)
_SKIP_TAGS = frozenset({"script", "style", "noscript"})


def normalize_text(raw: str | None) -> str:
    if not raw:
        return ""
    nfkc = unicodedata.normalize("NFKC", raw)
    collapsed = _WHITESPACE_RE.sub(" ", nfkc).strip()
    return collapsed.lower()


def canonical_url(raw_url: str | None) -> str:
    if not raw_url:
        return ""
    trimmed = raw_url.strip()
    if not trimmed:
        return ""
    try:
        parts = urlsplit(trimmed)
    except ValueError:
        return trimmed
    scheme = parts.scheme.lower()
    if scheme not in ("http", "https") or not parts.hostname:
        return trimmed

    host = parts.hostname.lower()
    try:
        port = parts.port
    except ValueError:
        return trimmed
    omit_port = port is None or (scheme == "http" and port == 80) or (scheme == "https" and port == 443)

    path = parts.path or "/"
    if len(path) > 1 and path.endswith("/"):
        path = path[:-1]

    filtered_query = _canonicalize_query(parts.query)

    netloc = host if omit_port else f"{host}:{port}"
    base = f"{scheme}://{netloc}{path}"
    return f"{base}?{filtered_query}" if filtered_query else base


def _canonicalize_query(raw_query: str) -> str:
    if not raw_query:
        return ""
    kept: list[tuple[str, str | None]] = []
    for part in raw_query.split("&"):
        if not part:
            continue
        if "=" in part:
            key, val = part.split("=", 1)
        else:
            key, val = part, None
        lower_key = key.lower()
        if lower_key.startswith("utm_") or lower_key in _TRACKING_PARAMS:
            continue
        kept.append((key, val))
    if not kept:
        return ""
    kept.sort(key=lambda kv: (kv[0], kv[1] or ""))
    return "&".join(k if v is None else f"{k}={v}" for k, v in kept)


def sha256_hex(text: str | None) -> str:
    return hashlib.sha256((text or "").encode("utf-8")).hexdigest()


def dedup_key(text: str | None, url: str | None) -> tuple[str, str]:
    cu = canonical_url(url)
    if cu.startswith("http://") or cu.startswith("https://"):
        basis = f"url:{cu}"
        return basis, sha256_hex(basis)
    nt = normalize_text(text)
    if nt:
        basis = f"text:{nt}"
        return basis, sha256_hex(basis)
    return "", ""


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip_depth = 0
        self._chunks: list[str] = []
        self.links: list[str] = []
        self._seen_links: set[str] = set()
        self.jsonld_blocks: list[str] = []
        self._in_jsonld = False
        self._jsonld_buf: list[str] = []
        self._in_title = False
        self._title_buf: list[str] = []
        self._in_h1 = False
        self._h1_buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        if t == "script" and "ld+json" in attr_map.get("type", "").lower():
            self._in_jsonld = True
            self._jsonld_buf = []
        if t in _SKIP_TAGS:
            self._skip_depth += 1
            return
        if t == "title":
            self._in_title = True
        elif t == "h1" and not self._h1_buf:
            self._in_h1 = True
        elif t == "a":
            href = attr_map.get("href", "").strip()
            if href.startswith(("http://", "https://")) and href not in self._seen_links:
                self._seen_links.add(href)
                self.links.append(href)
        if t in _BLOCK_TAGS:
            self._chunks.append("\n")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "script" and self._in_jsonld:
            self._in_jsonld = False
            block = "".join(self._jsonld_buf).strip()
            if block:
                self.jsonld_blocks.append(block)
            self._jsonld_buf = []
        if t in _SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
            return
        if t == "title":
            self._in_title = False
        elif t == "h1":
            self._in_h1 = False
        if t in _BLOCK_TAGS:
            self._chunks.append("\n")

    def handle_data(self, data: str) -> None:
        if self._in_jsonld:
            self._jsonld_buf.append(data)
        if self._skip_depth > 0:
            return
        if self._in_title:
            self._title_buf.append(data)
        if self._in_h1:
            self._h1_buf.append(data)
        self._chunks.append(data)

    @property
    def title(self) -> str:
        return " ".join("".join(self._title_buf).split()).strip()

    @property
    def h1(self) -> str:
        return " ".join("".join(self._h1_buf).split()).strip()

    def get_text(self) -> str:
        raw = "".join(self._chunks)
        lines = [" ".join(line.split()) for line in raw.splitlines()]
        return "\n".join(line for line in lines if line)


def html_to_text(html: str | None) -> str:
    if not html:
        return ""
    parser = _TextExtractor()
    parser.feed(html)
    parser.close()
    return parser.get_text()


def extract_links(html: str | None) -> list[str]:
    if not html:
        return []
    parser = _TextExtractor()
    parser.feed(html)
    parser.close()
    return parser.links


def extract_jsonld_job_postings(html: str | None) -> list[dict[str, str | None]]:
    if not html:
        return []
    parser = _TextExtractor()
    parser.feed(html)
    parser.close()
    results: list[dict[str, str | None]] = []
    for raw_block in parser.jsonld_blocks:
        try:
            parsed = json.loads(raw_block)
        except (ValueError, TypeError):
            continue
        for node in _iter_jsonld_nodes(parsed):
            node_type = node.get("@type")
            types = node_type if isinstance(node_type, list) else [node_type]
            if not any(isinstance(t, str) and t.lower() == "jobposting" for t in types):
                continue
            title = _as_str(node.get("title"))
            if not title:
                continue
            org = node.get("hiringOrganization")
            company = _as_str(org.get("name")) if isinstance(org, dict) else _as_str(org)
            location = _extract_location(node.get("jobLocation"))
            url = _as_str(node.get("url"))
            desc_raw = _as_str(node.get("description")) or ""
            description = html_to_text(desc_raw) if "<" in desc_raw else " ".join(desc_raw.split())
            results.append(
                {
                    "title": title,
                    "company": company,
                    "location": location,
                    "url": url,
                    "description_text": description,
                }
            )
    return results


def _iter_jsonld_nodes(obj: object):
    if isinstance(obj, list):
        for item in obj:
            yield from _iter_jsonld_nodes(item)
    elif isinstance(obj, dict):
        if "@graph" in obj:
            yield from _iter_jsonld_nodes(obj["@graph"])
        yield obj


def _extract_location(loc: object) -> str | None:
    if isinstance(loc, list) and loc:
        loc = loc[0]
    if isinstance(loc, str):
        return loc.strip() or None
    if isinstance(loc, dict):
        addr = loc.get("address")
        if isinstance(addr, dict):
            parts = [
                _as_str(addr.get("addressLocality")),
                _as_str(addr.get("addressRegion")),
                _as_str(addr.get("addressCountry")),
            ]
            joined = ", ".join(p for p in parts if p)
            return joined or None
        return _as_str(loc.get("name"))
    return None


def _as_str(val: object) -> str | None:
    if isinstance(val, str):
        s = val.strip()
        return s or None
    return None


def parse_job_html(html: str, source_url: str | None = None) -> ParsedJobPosting:
    parser = _TextExtractor()
    parser.feed(html or "")
    parser.close()

    full_text = parser.get_text()
    emails = list(dict.fromkeys(_EMAIL_RE.findall(full_text)))
    links = parser.links

    postings = extract_jsonld_job_postings(html)
    if postings:
        first = postings[0]
        title = (first["title"] or "Vaga sem titulo")[:300]
        url = first["url"] or source_url
        cu = canonical_url(url) or None
        desc = (first["description_text"] or full_text)[:32000]
        _, key = dedup_key(f"{title} {desc}", url)
        if not key:
            key = sha256_hex(title)
        return ParsedJobPosting(
            title=title,
            company=(first["company"][:160] if first["company"] else None),
            location=(first["location"][:160] if first["location"] else None),
            url=url,
            canonical_url=cu,
            description_text=desc,
            source="jsonld",
            content_hash=key,
            emails=emails,
            links=links,
        )

    title = (parser.h1 or parser.title or "Vaga sem titulo")[:300]
    cu = canonical_url(source_url) or None
    desc = full_text[:32000]
    _, key = dedup_key(f"{title} {desc}", source_url)
    if not key:
        key = sha256_hex(title)
    return ParsedJobPosting(
        title=title,
        company=None,
        location=None,
        url=source_url,
        canonical_url=cu,
        description_text=desc,
        source="html",
        content_hash=key,
        emails=emails,
        links=links,
    )
