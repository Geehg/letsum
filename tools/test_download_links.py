"""다운로드 점검 회귀 테스트. 네트워크 접속 없이 python3 -I tools/test_download_links.py 로 실행."""
from io import BytesIO
from pathlib import Path
import json
import runpy
import tempfile
import subprocess
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit

watch = runpy.run_path(str(Path(__file__).with_name("watch_sources.py")))
probe = watch["probe_link"]
URL = "https://example.org/font.zip"


class DownloadTests(unittest.TestCase):
    def test_verified_official_font_downloads(self):
        data = Path(__file__).resolve().parents[1] / "html" / "data"
        files = json.loads((data / "dl_files.json").read_text(encoding="utf-8"))
        pages = json.loads((data / "links.json").read_text(encoding="utf-8"))
        for fid, domain, weights in [
            ("k-770-balsa", "770.kr", ["Regular"]),
            ("k-thecircle", "www.thecircle.or.kr", ["B", "M", "L"]),
        ]:
            with self.subTest(font=fid):
                entries = files[fid]
                for item in [pages[fid], *entries]:
                    url = urlsplit(item["url"])
                    self.assertEqual((url.scheme, url.netloc), ("https", domain))
                for ext in ("TTF", "OTF"):
                    self.assertCountEqual([r["w"] for r in entries if r["fmt"] == ext], weights)

    def response(self, body, url=URL, code=200, direct=True):
        stream = BytesIO(body)
        stream.status = code
        with patch("urllib.request.urlopen", return_value=stream):
            return probe(url, direct=direct)["ok"]

    def test_official_page_without_early_webfont_field(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp, "data.js")
            source.write_text('{ id: "check", name: "한글", en: "Sample", dl: { page: "https://example.org/font" }, verified: "", webfont: {} }')
            opts = {"SITE_DATA": str(source), "LINKS": str(Path(tmp, "links.json"))}
            with patch.dict(watch["check_links"].__globals__, opts), patch("urllib.request.urlopen", side_effect=URLError("offline")):
                self.assertEqual(watch["check_links"]()["check"]["url"], "https://example.org/font")

    def test_full_or_partial_file(self):
        self.assertTrue(self.response(b"PK\x03\x04", code=206))
        self.assertTrue(self.response(b"OTTO", "https://example.org/font.otf"))
        self.assertTrue(self.response(b"PK\x03\x04", "https://example.org/getFile?fileNo=1"))

    def test_error_document_is_not_a_font(self):
        self.assertFalse(self.response(b"<!DOCTYPE html>"))
        self.assertFalse(self.response(b"<html>", "https://example.org/getFile?id=1"))
        self.assertFalse(self.response(b"", "https://example.org/font.otf"))
        self.assertTrue(self.response(b"<html>", direct=False))

    def test_blocked_probe_is_distinct_from_missing_file(self):
        for status, headers, expected in [(404, {}, False), (403, {}, False),
                                          (403, {"cf-mitigated": "challenge"}, None)]:
            with patch("urllib.request.urlopen", side_effect=HTTPError(URL, status, "", headers, None)):
                result = probe(URL, direct=True)
                self.assertIs(result["ok"], expected)
                self.assertEqual(result["code"], status)

    def test_retry_requires_valid_signature_and_https(self):
        for output, ok in [(b"OTTO200", True), (b"<html>200", False), (b"OTTO404", False)]:
            with patch("urllib.request.urlopen", side_effect=URLError("TLSV1_ALERT_PROTOCOL_VERSION")), \
                 patch("subprocess.run", return_value=subprocess.CompletedProcess([], 0, output)) as run:
                self.assertIs(probe("https://example.org/font.otf", direct=True)["ok"], ok)
                self.assertIn("=https", run.call_args.args[0])
                self.assertNotIn("-k", run.call_args.args[0])

    def test_invalid_certificate_is_not_retried(self):
        with patch("urllib.request.urlopen", side_effect=URLError("CERTIFICATE_VERIFY_FAILED")), \
             patch("subprocess.run") as run:
            self.assertFalse(probe(URL, direct=True)["ok"])
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
