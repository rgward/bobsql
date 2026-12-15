"""Extract only slide-shape text, in presentation order, from a PPTX."""

import io
import hashlib
import json
import posixpath
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PKG = "{http://schemas.openxmlformats.org/package/2006/relationships}"
CREDENTIAL = re.compile(
    r"""(?i)(\b(?:MSSQL_SA_PASSWORD|SA_PASSWORD|SQLCMDPASSWORD|password|pwd)\s*[:=]\s*N?|"""
    r"""[@$][a-z_]*password\s*=\s*N?)(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s;,"'<>]+)"""
)


def redact(text):
    return CREDENTIAL.subn(lambda match: match.group(1) + "<redacted>", text)


def sanitize_catalog(catalog):
    for deck in catalog["presentations"]:
        count = deck.get("credentialAssignmentsRedacted", 0)
        for slide in deck["slides"]:
            slide["text"], replacements = redact(slide["text"])
            count += replacements
        deck["credentialAssignmentsRedacted"] = count
        deck["textSha256"] = hashlib.sha256(
            json.dumps(deck["slides"], ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
    return catalog


def xml(archive, name):
    info = archive.getinfo(name)
    if info.file_size > 16 * 1024 * 1024:
        raise ValueError(f"Oversized slide XML: {name}")
    data = archive.read(name)
    if b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper():
        raise ValueError(f"DTD/entity declarations are not allowed: {name}")
    return ET.fromstring(data)


def paragraphs(element):
    if element.tag in (P + "extLst", A + "extLst"):
        return []
    for nv in element:
        if nv.tag.startswith(P + "nv"):
            props = nv.find(P + "cNvPr")
            if props is not None and props.get("hidden") in ("1", "true"):
                return []
    if element.tag == A + "p":
        text = "".join(
            "\n" if node.tag == A + "br" else node.text or ""
            for node in element.iter()
            if node.tag in (A + "t", A + "br")
        ).strip()
        return [text] if text else []
    return [text for child in element for text in paragraphs(child)]


class RemoteDeck(io.RawIOBase):
    """Read bounded cached byte ranges; never download embedded media."""

    block_size = 256 * 1024

    def __init__(self, url, size):
        if not url.startswith("https://") or not 0 < size <= 4 * 1024**3:
            raise ValueError("Expected an HTTPS deck of at most 4 GiB")
        self.url = url
        self.size = size
        self.position = 0
        self.blocks = {}

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=0):
        self.position = offset if whence == 0 else (self.position if whence == 1 else self.size) + offset
        if self.position < 0:
            raise ValueError("Negative deck offset")
        return self.position

    def read(self, size=-1):
        end = self.size if size < 0 else min(self.position + size, self.size)
        parts = []
        while self.position < end:
            block = self.position // self.block_size
            start = block * self.block_size
            if block not in self.blocks:
                if len(self.blocks) >= 128:
                    raise ValueError("Slide XML retrieval exceeded 32 MiB")
                last = min(start + self.block_size, self.size) - 1
                request = urllib.request.Request(self.url, headers={"Range": f"bytes={start}-{last}"})
                for attempt in range(3):
                    try:
                        with urllib.request.urlopen(request, timeout=60) as response:
                            if response.status != 206 or response.headers.get("Content-Range") != f"bytes {start}-{last}/{self.size}":
                                raise ValueError("Source does not support verified byte ranges")
                            content = response.read(last - start + 2)
                            if len(content) != last - start + 1:
                                raise ValueError("Source returned an incomplete byte range")
                            self.blocks[block] = content
                        break
                    except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
                        if attempt == 2 or (isinstance(error, urllib.error.HTTPError)
                                            and error.code not in (429, 500, 502, 503, 504)):
                            raise
                        print("Retrying a public slide range after a transient network error", file=sys.stderr)
                        time.sleep(attempt + 1)
            offset = self.position - start
            length = min(end - self.position, len(self.blocks[block]) - offset)
            parts.append(self.blocks[block][offset:offset + length])
            self.position += length
        return b"".join(parts)


def extract(data):
    with zipfile.ZipFile(io.BytesIO(data) if isinstance(data, bytes) else data) as archive:
        if len(archive.infolist()) > 100000:
            raise ValueError("PPTX has too many ZIP entries")
        presentation = xml(archive, "ppt/presentation.xml")
        relationships = {
            item.get("Id"): item
            for item in xml(archive, "ppt/_rels/presentation.xml.rels")
        }
        slides = []
        hidden = 0
        redactions = 0
        for number, item in enumerate(presentation.findall(P + "sldIdLst/" + P + "sldId"), 1):
            relation = relationships[item.get(R + "id")]
            if relation.get("TargetMode") == "External" or not relation.get("Type", "").endswith("/slide"):
                raise ValueError("Slide relationship must refer to an internal slide")
            target = relation.get("Target", "")
            name = posixpath.normpath(posixpath.join("ppt", target)) if not target.startswith("/") else target[1:]
            if not name.startswith("ppt/slides/") or ".." in name.split("/"):
                raise ValueError("Slide outside PPTX slide directory")
            slide = xml(archive, name)
            if slide.get("show") in ("0", "false"):
                hidden += 1
                continue
            shape_tree = slide.find(P + "cSld/" + P + "spTree")
            text = "\n".join(paragraphs(shape_tree)) if shape_tree is not None else ""
            text, replacements = redact(text)
            redactions += replacements
            slides.append({"number": number, "text": text})
        return {"slides": slides, "hiddenSlidesExcluded": hidden,
                "credentialAssignmentsRedacted": redactions}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    if "--sanitize-json" in sys.argv:
        result = sanitize_catalog(json.load(sys.stdin))
    elif "--remote" in sys.argv:
        request = json.load(sys.stdin)
        try:
            result = extract(RemoteDeck(request["url"], request["size"]))
        except Exception as error:
            # HTTP errors can contain the signed URL; never put it in logs.
            sys.exit(f"Remote slide extraction failed ({type(error).__name__})")
    else:
        result = extract(sys.stdin.buffer.read())
    json.dump(result, sys.stdout, ensure_ascii=False)
