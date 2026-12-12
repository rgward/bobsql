import base64
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from build import catalog_records
import build as portal
from extract import A, P, PKG, R, RemoteDeck, extract


def fixture(slides, order=None):
    buffer = io.BytesIO()
    order = order or list(range(1, len(slides) + 1))
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("ppt/presentation.xml",
                        f'<p:presentation xmlns:p="{P[1:-1]}" xmlns:r="{R[1:-1]}"><p:sldIdLst>' +
                        "".join(f'<p:sldId r:id="rId{i}"/>' for i in order) +
                        "</p:sldIdLst></p:presentation>")
        archive.writestr("ppt/_rels/presentation.xml.rels",
                        f'<Relationships xmlns="{PKG[1:-1]}">' +
                        "".join(f'<Relationship Id="rId{i}" Type="example/slide" Target="slides/slide{i}.xml"/>'
                                for i in range(1, len(slides) + 1)) + "</Relationships>")
        for i, (attributes, content) in enumerate(slides, 1):
            archive.writestr(f"ppt/slides/slide{i}.xml",
                            f'<p:sld xmlns:p="{P[1:-1]}" xmlns:a="{A[1:-1]}" {attributes}>'
                            f"<p:cSld><p:spTree>{content}</p:spTree></p:cSld></p:sld>")
        archive.writestr("ppt/notesSlides/notesSlide1.xml", "<private>NOTES MUST NOT APPEAR</private>")
        archive.writestr("ppt/comments/comment1.xml", "<private>COMMENT MUST NOT APPEAR</private>")
        archive.writestr("docProps/core.xml", "<private>INCIDENTAL METADATA</private>")
    return buffer.getvalue()


def shape(text, hidden=False):
    return (f'<p:sp><p:nvSpPr><p:cNvPr hidden="{int(hidden)}"/></p:nvSpPr>'
            f"<p:txBody><a:p><a:r><a:t>{text}</a:t></a:r></a:p></p:txBody></p:sp>")


class ExtractionTests(unittest.TestCase):
    def test_presentation_order_hidden_slides_and_private_parts(self):
        data = fixture([("", shape("FIRST")), ('show="0"', shape("HIDDEN")), ("", shape("LAST"))],
                       order=[3, 2, 1])
        result = extract(data)
        self.assertEqual(result["slides"], [{"number": 1, "text": "LAST"}, {"number": 3, "text": "FIRST"}])
        self.assertEqual(result["hiddenSlidesExcluded"], 1)

    def test_hidden_shapes_groups_and_empty_image_slide(self):
        group = '<p:grpSp><p:nvGrpSpPr><p:cNvPr hidden="1"/></p:nvGrpSpPr>' + shape("HIDDEN GROUP") + "</p:grpSp>"
        result = extract(fixture([("", shape("VISIBLE") + shape("HIDDEN", True) + group), ("", "<p:pic/>")]))
        self.assertEqual([slide["text"] for slide in result["slides"]], ["VISIBLE", ""])

    def test_credentials_are_redacted_before_indexing(self):
        text = "MSSQL_SA_" + "PASSWORD=" + "sample-only-value"
        result = extract(fixture([("", shape(text))]))
        self.assertNotIn("sample-only-value", result["slides"][0]["text"])
        self.assertIn("<redacted>", result["slides"][0]["text"])
        self.assertEqual(result["credentialAssignmentsRedacted"], 1)

    def test_rejects_dtd_in_slide_xml(self):
        with self.assertRaises(ValueError):
            extract(fixture([("", "<!DOCTYPE x>" + shape("unsafe"))]))

    def test_remote_ranges_are_cached_and_seekable(self):
        data = fixture([("", shape("RANGE READ"))])

        class Response(io.BytesIO):
            status = 206
            headers = {"Content-Range": f"bytes 0-{len(data) - 1}/{len(data)}"}

        with patch("urllib.request.urlopen", return_value=Response(data)) as request:
            result = extract(RemoteDeck("https://example.test/deck", len(data)))
            self.assertEqual(result["slides"][0]["text"], "RANGE READ")
            self.assertEqual(request.call_count, 1)

    def test_rejects_source_ignoring_range(self):
        class Response(io.BytesIO):
            status = 200
            headers = {}

        with patch("urllib.request.urlopen", return_value=Response(b"not a byte range")):
            with self.assertRaises(ValueError):
                RemoteDeck("https://example.test/deck", 20).read(1)


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.source = {"root": "/approved", "share": "public-share", "collectionUrl": "https://aka.ms/bobwardms"}
        self.item = {"id": "12345678-1234-1234-1234-123456789abc", "filename": "Demo.pptx",
                     "folder": "SQLBits 2026", "revision": "v1", "modified": "2026-03-01T10:00:00Z",
                     "sourceUrl": "https://onedrive.live.com/?id=%2Fapproved%2Fdeck.pptx&redeem=public-share"}
        self.deck = {**self.item, "title": "<script>title</script>",
                     "slides": [{"number": 1, "text": "Cover\nBob Ward"},
                                {"number": 3, "text": "Azure SQL Hyperscale vector search\nbody text"}]}

    def records(self):
        return catalog_records({"presentations": [self.item]}, {"presentations": [self.deck]}, self.source, {})

    def embeddings(self, **changes):
        records = self.records()
        texts = portal.embedding_documents(records, {"presentations": [self.deck]})
        vectors = {id: {"sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
                        "vector": base64.b64encode(bytes(portal.EMBEDDING_MODEL["dimensions"])).decode()}
                   for id, text in texts.items()}
        return {**portal.EMBEDDING_MODEL, "scale": 127, "vectors": vectors, **changes}

    def test_categories_without_published_slides_and_removal(self):
        record = self.records()[0]
        self.assertEqual(record["year"], "2026")
        self.assertIn("Hyperscale", record["technologies"])
        self.assertIn("SQL + AI", record["technologies"])
        self.assertNotIn("slides", record)
        self.assertIn("presentation from SQLBits 2026.", record["description"])
        self.assertEqual(catalog_records({"presentations": []}, {"presentations": [self.deck]}, self.source, {}), [])

    def test_categories_come_from_slide_titles_not_body_text(self):
        self.deck["slides"] = [{"number": 1, "text": "Cover\nKubernetes Fabric vectors everywhere"},
                               {"number": 2, "text": "Agenda\nAzure SQL Hyperscale internals"}]
        self.assertEqual(self.records()[0]["technologies"], [])
        self.deck["slides"][1]["text"] = "Hyperscale\nbody"
        self.assertEqual(self.records()[0]["technologies"], ["Hyperscale"])

    def test_most_recently_modified_decks_come_first(self):
        older = {**self.item, "id": "22345678-1234-1234-1234-123456789abc", "filename": "Older.pptx",
                 "modified": "2025-01-01T00:00:00Z"}
        newest = {**self.item, "id": "32345678-1234-1234-1234-123456789abc", "filename": "Newest.pptx",
                  "modified": "2026-11-19T23:04:45Z"}
        extracted = [{**deck, "title": deck["filename"], "slides": []} for deck in (older, newest)]
        records = catalog_records({"presentations": [older, self.item, newest]}, {"presentations": extracted},
                                  self.source, {})
        self.assertEqual([record["updated"] for record in records], ["2026-11-19", "2026-03-01", "2025-01-01"])
        self.item["modified"] = "yesterday"
        with self.assertRaises(ValueError):
            self.records()

    def test_embeddings_must_match_current_text_and_model(self):
        catalog = {"presentations": [self.deck]}
        vectors = portal.verified_vectors(self.records(), catalog, self.embeddings())
        self.assertEqual(list(vectors), [self.item["id"]])
        stale = self.embeddings()
        stale["vectors"][self.item["id"]]["sha256"] = "0" * 64
        with self.assertRaises(ValueError):
            portal.verified_vectors(self.records(), catalog, stale)
        with self.assertRaises(ValueError):
            portal.verified_vectors(self.records(), catalog, self.embeddings(model="another/model"))
        with self.assertRaises(ValueError):
            portal.verified_vectors(self.records(), catalog, self.embeddings(vectors={}))
        short = self.embeddings()
        short["vectors"][self.item["id"]]["vector"] = base64.b64encode(b"\0").decode()
        with self.assertRaises(ValueError):
            portal.verified_vectors(self.records(), catalog, short)

    def test_stale_content_and_out_of_scope_sources_fail(self):
        self.deck["revision"] = "old"
        with self.assertRaises(ValueError):
            self.records()
        self.deck["revision"] = "v1"
        self.item["sourceUrl"] = "https://onedrive.live.com/?id=%2Fprivate%2Fdeck.pptx&redeem=public-share"
        with self.assertRaises(ValueError):
            self.records()

    def test_duplicate_slide_numbers_fail(self):
        self.deck["slides"] *= 2
        with self.assertRaises(ValueError):
            self.records()

    def test_catalog_escapes_titles_and_never_publishes_slide_text(self):
        self.deck["slides"] = [{"number": 3, "text": '<img src=x onerror="alert(1)">\nsecret slide title'}]
        with tempfile.TemporaryDirectory() as temporary:
            data = Path(temporary)
            (data / "assets").mkdir()
            for name in ("catalog.css", "catalog.js"):
                (data / "assets" / name).write_text("", encoding="utf-8")
            for name, value in (("source.json", self.source), ("inventory.json", {"presentations": [self.item]}),
                                ("catalog.json", {"presentations": [self.deck]}), ("annotations.json", {}),
                                ("embeddings.json", self.embeddings())):
                (data / name).write_text(json.dumps(value), encoding="utf-8")
            with patch.object(portal, "DATA", data), patch.object(portal, "GENERATED", data / "generated"):
                portal.build()
            page = (data / "generated" / "index.md").read_text(encoding="utf-8")
            self.assertNotIn("<script>", page)
            self.assertNotIn("<img", page)
            self.assertIn("&lt;script&gt;title", page)
            self.assertNotIn("&lt;img", page)
            self.assertFalse((data / "generated" / "decks").exists())
            published = json.loads((data / "generated" / "assets" / "catalog.json").read_text(encoding="utf-8"))
            self.assertNotIn("slides", published[0])
            vectors = (data / "generated" / "assets" / "vectors.json").read_text(encoding="utf-8")
            self.assertIn(self.item["id"], vectors)
            self.assertNotIn("secret slide title", vectors + json.dumps(published))


if __name__ == "__main__":
    unittest.main()
