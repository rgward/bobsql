import io
import json
from pathlib import Path
import shutil
import subprocess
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
            for name in ("catalog.css", "deck-search.js", "catalog.js"):
                (data / "assets" / name).write_text("", encoding="utf-8")
            downloads = {"repository": "rgward/bobsql", "tag": "decks",
                         "assets": {"demo.pptx": {"id": self.item["id"], "revision": "v1", "size": 2097152}}}
            for name, value in (("source.json", self.source), ("inventory.json", {"presentations": [self.item]}),
                                ("catalog.json", {"presentations": [self.deck]}), ("annotations.json", {}),
                                ("downloads.json", downloads)):
                (data / name).write_text(json.dumps(value), encoding="utf-8")
            with patch.object(portal, "DATA", data), patch.object(portal, "GENERATED", data / "generated"):
                portal.build()
            page = (data / "generated" / "index.md").read_text(encoding="utf-8")
            self.assertIn('data-index="assets/search-index.json"', page)
            self.assertNotIn("<script>", page)
            self.assertNotIn("<img", page)
            self.assertIn("&lt;script&gt;title", page)
            self.assertNotIn("&lt;img", page)
            self.assertFalse((data / "generated" / "decks").exists())
            published = json.loads((data / "generated" / "assets" / "catalog.json").read_text(encoding="utf-8"))
            self.assertNotIn("slides", published[0])
            url = "https://github.com/rgward/bobsql/releases/download/decks/demo.pptx"
            self.assertEqual(published[0]["download"], {"url": url, "size": 2097152})
            self.assertIn(f'<a href="{url}">', page)
            index = json.loads((data / "generated" / "assets" / "search-index.json").read_text(encoding="utf-8"))
            self.assertEqual(index["ids"], [self.item["id"]])
            self.assertIn("secret", index["terms"])
            self.assertNotIn("secret slide title", json.dumps(index) + json.dumps(published))


def inventory_item(number, filename, folder, modified):
    return {"id": f"{number:08d}-1234-1234-1234-123456789abc", "filename": filename, "folder": folder,
            "modified": modified, "revision": f"r{number}", "size": number * 1000}


class DownloadTests(unittest.TestCase):
    def test_event_year_ignores_product_versions(self):
        self.assertEqual(portal.event_year("SQL Saturday Houston Nov 2025", "SQL Server 2025 AI-ready.pptx"), "2025")
        self.assertEqual(portal.event_year("Ignite_2015", "Deck.pptx"), "2015")
        self.assertIsNone(portal.event_year("SQL2017", "Experience SQL Server 2017.pptx"))
        self.assertIsNone(portal.event_year("SQL Server Internals", "Debugging SQL 2005 Toughest Problems.pptx"))

    def test_newest_version_of_each_talk_from_cutoff_with_overrides(self):
        decks = [inventory_item(1, "Hyperscale Deep Dive.pptx", "PASS Summit 2024", "2024-11-01T00:00:00Z"),
                 inventory_item(2, "Hyperscale deep-dive.pptx", "SQLBits 2026", "2026-04-01T00:00:00Z"),
                 inventory_item(3, "Inside Tempdb.pptx", "SQL Server Internals", "2025-06-10T00:00:00Z"),
                 inventory_item(4, "Debugging SQL 2005.pptx", "SQL Server Internals", "2025-06-10T00:00:00Z"),
                 inventory_item(5, "Old Talk.pptx", "PASS Summit 2014", "2014-11-01T00:00:00Z"),
                 inventory_item(6, "Skip Me.pptx", "SQLBits 2026", "2026-04-01T00:00:00Z")]
        inventory = {"presentations": decks}
        annotations = {decks[4]["id"]: {"download": True}, decks[5]["id"]: {"download": False}}
        self.assertEqual(portal.select_downloads(inventory, annotations), {
            decks[1]["id"]: "hyperscale-deep-dive.pptx", decks[2]["id"]: "inside-tempdb.pptx",
            decks[4]["id"]: "old-talk.pptx"})
        with self.assertRaises(ValueError):
            portal.select_downloads(inventory, {decks[0]["id"]: {"download": "yes"}})

    def test_archive_copies_point_to_the_downloadable_newest_version(self):
        source = {"root": "/approved", "share": "s", "collectionUrl": "https://aka.ms/bobwardms"}
        items, decks = [], []
        for number, folder, modified in ((1, "PASS Summit 2024", "2024-11-01T00:00:00Z"),
                                         (2, "SQLBits 2026", "2026-04-01T00:00:00Z")):
            item = {**inventory_item(number, "Hyperscale Deep Dive.pptx", folder, modified),
                    "sourceUrl": f"https://onedrive.live.com/?id=%2Fapproved%2F{number}.pptx&redeem=s"}
            items.append(item)
            decks.append({**item, "title": "Hyperscale Deep Dive", "slides": []})
        links = {items[1]["id"]: {"url": "https://example.test/new.pptx", "size": 5}}
        old, new = sorted(catalog_records({"presentations": items}, {"presentations": decks}, source, {}, links),
                          key=lambda record: record["updated"])
        self.assertNotIn("newerVersion", new)
        self.assertEqual(old["newerVersion"], {"id": items[1]["id"], "conference": "SQLBits 2026",
                                               "url": "https://example.test/new.pptx", "size": 5})

    def test_only_published_assets_become_download_links(self):
        deck = inventory_item(1, "Deck.pptx", "SQLBits 2026", "2026-04-01T00:00:00Z")
        manifest = {"repository": "rgward/bobsql", "tag": "decks",
                    "assets": {"deck.pptx": {"id": deck["id"], "revision": "r1", "size": 1000},
                               "removed.pptx": {"id": "gone", "revision": "r9", "size": 5}}}
        links = portal.download_links(manifest, {"presentations": [deck]})
        self.assertEqual(links, {deck["id"]: {
            "url": "https://github.com/rgward/bobsql/releases/download/decks/deck.pptx", "size": 1000}})
        manifest["assets"] = {"../evil.pptx": {"id": deck["id"], "revision": "r1", "size": 1}}
        with self.assertRaises(ValueError):
            portal.download_links(manifest, {"presentations": [deck]})


def search_record(number, title, slides, technologies=(), conference="SQLBits 2026"):
    deck_id = f"{number:08d}-1234-1234-1234-123456789abc"
    record = {"id": deck_id, "title": title, "conference": conference, "year": "2026",
              "sourceFolder": conference, "technologies": list(technologies), "filename": f"{title}.pptx",
              "description": f"Presentation from {conference}."}
    return record, {"id": deck_id, "slides": [{"number": i, "text": text} for i, text in enumerate(slides, 1)]}


class SearchIndexTests(unittest.TestCase):
    def test_fields_are_masked_and_only_words_and_pairs_are_stored(self):
        record, deck = search_record(1, "Inside Tempdb", ["Version store\ntempdb holds the secret slide title"],
                                     technologies=["SQL Server"])
        index = portal.search_index([record], {"presentations": [deck]})
        mask = lambda term: index["terms"][term][2]
        self.assertEqual(mask("tempdb"), 1 | 8 | 64)
        self.assertEqual(mask("version"), 32)
        self.assertEqual(mask("server"), 4)
        self.assertEqual(mask("sqlbits"), 2 | 16)
        self.assertGreater(index["terms"]["tempdb"][1], index["terms"]["holds"][1])
        self.assertIn("version store", index["pairs"])
        self.assertTrue(all(" " not in term for term in index["terms"]))
        self.assertTrue(all(pair.count(" ") == 1 for pair in index["pairs"]))
        self.assertNotIn("secret slide title", json.dumps(index))

    def test_joined_identifiers_also_index_compounds(self):
        self.assertEqual(portal.analyze("T-SQL sys.dm_exec_requests k8s"),
                         (["sql", "tsql", "sys", "dm", "exec", "requests", "sysdmexecrequests", "8", "k8s"],
                          ["sql", "sys", "dm", "exec", "requests", "8"]))


ENGINE_SCRIPT = r"""
const fs = require("fs");
const DeckSearch = require(process.argv[2]);
const input = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const engine = DeckSearch.createEngine(input.index);
const output = { analyze: input.samples.map(text => DeckSearch.analyze(text)), queries: {} };
for (const text of input.queries) {
  const result = engine.search(text);
  output.queries[text] = {
    clauses: result.clauses, notes: result.notes,
    hits: result.hits.map(hit => ({ id: hit.id, matched: hit.matched, mask: hit.mask, terms: [...hit.terms].sort() }))
  };
}
output.segments = DeckSearch.segments("Inside Tempdb for T-SQL", term => term === "tempdb" || term === "tsql");
process.stdout.write(JSON.stringify(output));
"""


@unittest.skipUnless(shutil.which("node"), "Node.js is required to test deck-search.js")
class EngineTests(unittest.TestCase):
    SAMPLES = ["SQL Server 2025 \u2014 T-SQL's sys.dm_exec_requests", "k8s Caf\u00e9 NA\u00cfVE \uff34\uff25\uff2d\uff30DB",
               "1234567 123456 a I'm tempdb_123 x.y.z", "http://www.example.com/path?id=42 20% don\u2019t",
               "ISTANBUL \u0130stanbul stra\u00dfe \u03a3\u039f\u03a3"]

    @classmethod
    def setUpClass(cls):
        decks = [
            search_record(1, "Inside Tempdb", ["Tempdb internals\nversion store and temp tables"]),
            search_record(2, "Query Store deep dive", ["Query Store\nplans captured by the query store"]),
            search_record(3, "Concurrency", ["Isolation\nread committed snapshot isolation avoids blocking"]),
            search_record(4, "Azure SQL Hyperscale", ["Architecture\npage servers and tempdb in Azure; a deadlock is rare"],
                          technologies=["Azure SQL", "Hyperscale"]),
            search_record(5, "Data store", ["Results\nstore query results with RCSI"]),
            search_record(6, "Troubleshooting deadlocks", ["Deadlock graphs\nwhich session was chosen"]),
        ]
        cls.ids = {record["title"]: record["id"] for record, _ in decks}
        index = portal.search_index([record for record, _ in decks], {"presentations": [deck for _, deck in decks]})
        queries = ["deadlock", "deadlocks", "deadlok", "rcsi", '"query store"', "store query", "tempdb", "tempdb -azure",
                   "temp db", "hyper", "xyzzy tempdb", "the", "-azure"]
        with tempfile.TemporaryDirectory() as temporary:
            script, data = Path(temporary) / "engine.cjs", Path(temporary) / "input.json"
            script.write_text(ENGINE_SCRIPT, encoding="utf-8")
            data.write_text(json.dumps({"index": index, "samples": cls.SAMPLES, "queries": queries}), encoding="utf-8")
            engine = portal.DATA / "assets" / "deck-search.js"
            completed = subprocess.run(["node", str(script), str(engine), str(data)], capture_output=True,
                                       text=True, encoding="utf-8", check=True, timeout=60)
        cls.output = json.loads(completed.stdout)

    def titles(self, query, matched_all=True):
        result = self.output["queries"][query]
        by_id = {value: key for key, value in self.ids.items()}
        return [by_id[hit["id"]] for hit in result["hits"] if not matched_all or hit["matched"] == result["clauses"]]

    def test_tokenizer_matches_python(self):
        for text, actual in zip(self.SAMPLES, self.output["analyze"]):
            with self.subTest(text=text):
                self.assertEqual((actual["terms"], actual["parts"]), portal.analyze(text))

    def test_title_matches_rank_above_slide_text_and_plurals_match(self):
        self.assertEqual(self.titles("deadlock"), ["Troubleshooting deadlocks", "Azure SQL Hyperscale"])
        self.assertEqual(self.titles("deadlocks"), ["Troubleshooting deadlocks", "Azure SQL Hyperscale"])

    def test_misspelling_uses_close_spellings_and_their_plurals(self):
        self.assertEqual(sorted(self.titles("deadlok")), ["Azure SQL Hyperscale", "Troubleshooting deadlocks"])
        self.assertEqual(self.output["queries"]["deadlok"]["notes"]["fuzzy"][0][0], "deadlok")

    def test_acronyms_match_spelled_out_phrases(self):
        self.assertEqual(sorted(self.titles("rcsi")), ["Concurrency", "Data store"])

    def test_quoted_phrase_requires_word_order(self):
        self.assertEqual(self.titles('"query store"'), ["Query Store deep dive"])
        self.assertEqual(sorted(self.titles("store query")), ["Data store", "Query Store deep dive"])

    def test_exclusion_joined_words_and_prefixes(self):
        self.assertEqual(sorted(self.titles("tempdb")), ["Azure SQL Hyperscale", "Inside Tempdb"])
        self.assertEqual(self.titles("tempdb -azure"), ["Inside Tempdb"])
        self.assertEqual(self.titles("temp db")[0], "Inside Tempdb")
        self.assertEqual(self.titles("hyper"), ["Azure SQL Hyperscale"])
        self.assertNotIn("Azure SQL Hyperscale", self.titles("-azure"))
        self.assertEqual(len(self.titles("-azure")), 5)

    def test_all_words_must_match_with_partial_fallback(self):
        result = self.output["queries"]["xyzzy tempdb"]
        self.assertEqual(self.titles("xyzzy tempdb"), [])
        self.assertEqual(result["notes"]["missing"], ["xyzzy"])
        self.assertEqual(sorted(self.titles("xyzzy tempdb", matched_all=False)), ["Azure SQL Hyperscale", "Inside Tempdb"])
        self.assertEqual(self.output["queries"]["the"]["notes"]["ignored"], ["the"])

    def test_title_highlights_cover_matching_words_only(self):
        self.assertEqual(self.output["segments"], [{"text": "Inside ", "mark": False}, {"text": "Tempdb", "mark": True},
                                                   {"text": " for ", "mark": False}, {"text": "T-SQL", "mark": True}])


if __name__ == "__main__":
    unittest.main()
