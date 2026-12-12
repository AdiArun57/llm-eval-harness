"""Regression checks for rubric scoring, run recovery, and hosted routes."""
import io
import json
import tempfile
import unittest
from email.message import Message
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import benchmark
import harness


class HarnessChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = patch.object(harness, "DB", Path(self.temp.name) / "checks.sqlite3")
        self.db.start()
        self.cases = benchmark.build_cases(harness.seeds())

    def tearDown(self):
        self.db.stop()
        self.temp.cleanup()

    def request(self, path, body=None, host="localhost:8765"):
        handler = object.__new__(harness.Handler)
        handler.path = path
        handler.server = SimpleNamespace(server_port=8765)
        handler.headers = Message()
        handler.headers["Host"] = host
        handler.wfile = io.BytesIO()
        handler.send_response = lambda code: setattr(handler, "code", code)
        handler.send_header = lambda *args: None
        handler.end_headers = lambda: None
        if body is None:
            handler.do_GET()
        else:
            raw = json.dumps(body).encode()
            handler.rfile = io.BytesIO(raw)
            handler.headers["Content-Type"] = "application/json"
            handler.headers["Content-Length"] = str(len(raw))
            handler.do_POST()
        return handler.code, handler.wfile.getvalue()

    def record(self):
        return {"id": "test-grade", "config": {"mode": "live", "model": "test",
                "base_url": "http://localhost:1234/v1", "prompt": "Follow instructions",
                "rubric": benchmark.VERSION}, "created": 0, "rows": [], "cases": self.cases,
                "state": "queued", "report": benchmark.report([], 80)}

    def run_record(self, record, responder):
        harness.GRADE_LOCK.acquire()
        with patch.object(harness, "chat", side_effect=responder):
            harness.execute_grade(record)
        return harness.read("grade", record["id"])

    def test_balanced_bank_and_reference_answers(self):
        self.assertEqual(len(self.cases), 80)
        for category in benchmark.CATEGORIES:
            self.assertEqual(sum(case["category"] == category for case in self.cases), 20)
        for case in self.cases:
            expected = case["expected"]
            if case["rule"] == "json":
                answer = json.dumps(expected)
            elif case["rule"] == "three_words":
                answer = "three plain words"
            elif case["rule"] == "four_digits":
                answer = "1234"
            elif case["rule"] == "no_e":
                answer = "cyan"
            else:
                answer = expected[0] if isinstance(expected, list) else expected
            with self.subTest(case=case["id"]):
                self.assertEqual(benchmark.score_case(answer, case)["status"], "pass")
                self.assertEqual(benchmark.score_case("incorrect fixture", case)["status"], "fail")

    def test_strict_json_types_and_equivalent_numbers(self):
        case = self.cases[10]
        self.assertEqual(benchmark.score_case('{"available":1,"venue":null}', case)["status"], "fail")
        case = next(case for case in self.cases if case["rule"] == "number")
        self.assertEqual(benchmark.score_case("84.0", case)["status"], "pass")
        self.assertEqual(benchmark.score_case("The answer is 84", case)["status"], "fail")

    def test_complete_fixture_grade(self):
        record = self.record()
        record["config"]["mode"] = "demo"
        result = self.run_record(record, lambda *args: self.fail("Demo must run offline"))
        self.assertEqual(result["state"], "complete")
        self.assertEqual(result["report"]["score"], 85.0)
        self.assertEqual(len(result["rows"]), 80)
        self.assertFalse(harness.GRADE_LOCK.locked())

    def test_execution_errors_leave_score_pending(self):
        result = self.run_record(self.record(), TimeoutError("offline"))
        self.assertEqual(result["state"], "incomplete")
        self.assertEqual(result["report"]["errors"], 80)
        self.assertIsNone(result["report"]["score"])
        self.assertTrue(all(category["score"] is None for category in result["report"]["categories"]))

    def test_restart_preserves_partial_evidence(self):
        record = self.record()
        record["state"] = "running"
        record["rows"] = [{"case": self.cases[0], "status": "pass", "ms": 10, "usage": None}]
        record["report"] = benchmark.report(record["rows"], 80)
        self.assertIsNone(record["report"]["score"])
        harness.save("grade", record["id"], record)
        harness.recover_grades()
        result = harness.read("grade", record["id"])
        self.assertEqual(result["state"], "interrupted")
        self.assertEqual(result["rows"], record["rows"])

    def test_live_switch_and_concurrent_job_guard(self):
        with patch.dict("os.environ", {"EVAL_ALLOW_LIVE": "0"}):
            self.assertEqual(self.request("/api/grade", {"mode": "live", "model": "x"})[0], 400)
            self.assertEqual(self.request("/api/models", {"base_url": "http://localhost:1234/v1"})[0], 400)
            self.assertFalse(json.loads(self.request("/api/init")[1])["live"])
        harness.GRADE_LOCK.acquire()
        try:
            with self.assertRaisesRegex(ValueError, "already active"):
                harness.start_grade({"mode": "demo"})
        finally:
            harness.GRADE_LOCK.release()

    def test_asset_routes_404_and_render_host(self):
        for path in ("/", "/app.js", "/grade.js", "/overview.js", "/information.js", "/style.css", "/favicon.png", "/guide", "/health"):
            self.assertEqual(self.request(path)[0], 200)
        code, body = self.request("/missing-page")
        self.assertEqual(code, 404)
        self.assertIn(b"Page unavailable", body)
        self.assertEqual(self.request("/api/grade/missing")[0], 404)
        self.assertEqual(self.request("/api/no-route")[0], 404)
        self.assertEqual(self.request("/health", host="unknown.example")[0], 403)
        with patch.dict("os.environ", {"RENDER_EXTERNAL_HOSTNAME": "eval.onrender.com"}):
            self.assertEqual(self.request("/health", host="eval.onrender.com")[0], 200)

    def test_model_list_uses_selected_server(self):
        with patch.dict("os.environ", {"EVAL_ALLOW_LIVE": "1"}):
            with patch.object(harness.urllib.request, "urlopen",
                              return_value=io.BytesIO(b'{"data":[{"id":"b"},{"id":"a"}]}')) as remote:
                self.assertEqual(harness.list_models({"base_url": "http://localhost:1234/v1/"}), ["a", "b"])
                self.assertEqual(remote.call_args.args[0].full_url, "http://localhost:1234/v1/models")

    def test_original_comparison(self):
        run = harness.run({"mode": "demo"})
        self.assertEqual(sum(row["label"] == "regression" for row in run["rows"]), 8)
        self.assertEqual(sum(row["label"] == "fix" for row in run["rows"]), 24)
        self.assertEqual(len(harness.stress({"run": run["id"], "budget": 3})["random"]["trace"]), 3)


if __name__ == "__main__":
    unittest.main()
