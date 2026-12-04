"""Tests for the Topic Suggestion bank (no network, no API key, no Gemini).

Run from the repo root, same as the other tests:
    python -m unittest discover -s tests -p "test_topics.py" -v
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.topic_service import (
    create_topic,
    generate_topic,
    generate_topics,
    load_topics,
    list_topics,
    get_topic,
    parse_generated_topic,
    parse_generated_topics,
    suggest_topic,
    suggest_topics,
    mark_used,
    counts,
)


def _bank_copy(tmpdir):
    """Copy the real bank into a temp file so tests never touch data/topics.json."""
    src = Path(__file__).resolve().parent.parent / "data" / "topics.json"
    dst = Path(tmpdir) / "topics.json"
    dst.write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
    return dst


class TestTopicBank(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.path = _bank_copy(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def test_bank_has_10_verified_topics(self):
        topics = load_topics(self.path)
        self.assertEqual(len(topics), 10)
        ids = [t["id"] for t in topics]
        self.assertEqual(ids, ["07", "08", "09", "10", "11", "12", "13", "14", "15", "16"])
        for t in topics:
            self.assertTrue(t["hook"].strip())
            self.assertTrue(t["fact"].strip())
            self.assertTrue(t["source"].strip())
            self.assertEqual(t["status"], "unused")

    def test_get_topic_by_id(self):
        t = get_topic("07", self.path)
        self.assertEqual(t["hook"], "Oxford University is older than the Aztec Empire.")
        with self.assertRaises(KeyError):
            get_topic("99", self.path)

    def test_suggest_returns_unused_only(self):
        t = suggest_topic(self.path)
        self.assertIsNotNone(t)
        self.assertEqual(t["status"], "unused")

    def test_suggest_three_are_distinct(self):
        topics = suggest_topics(3, self.path)
        self.assertEqual(len(topics), 3)
        self.assertEqual(len({t["id"] for t in topics}), 3)

    def test_mark_used_persists_and_hides_from_unused(self):
        mark_used("07", used=True, path=self.path)
        self.assertEqual(get_topic("07", self.path)["status"], "used")
        self.assertNotIn("07", [t["id"] for t in list_topics(only_unused=True, path=self.path)])
        self.assertEqual(counts(self.path), {"total": 10, "unused": 9, "used": 1})
        # Undo works
        mark_used("07", used=False, path=self.path)
        self.assertEqual(get_topic("07", self.path)["status"], "unused")

    def test_create_topic_appends_with_next_id(self):
        t = create_topic("Test hook.", "Test fact.", "Test source.", path=self.path)
        self.assertEqual(t["id"], "17")
        self.assertEqual(t["status"], "unused")
        self.assertEqual(len(load_topics(self.path)), 11)
        self.assertEqual(get_topic("17", self.path)["hook"], "Test hook.")
        with self.assertRaises(ValueError):
            create_topic("", "Test fact.", path=self.path)
        with self.assertRaises(ValueError):
            create_topic("Test hook.", "", path=self.path)

    def test_suggest_none_when_all_used(self):
        for t in load_topics(self.path):
            mark_used(t["id"], used=True, path=self.path)
        self.assertIsNone(suggest_topic(self.path))
        self.assertEqual(suggest_topics(3, self.path), [])


class TestGenerateTopicParsing(unittest.TestCase):
    def test_parse_valid_json(self):
        t = parse_generated_topic('{"hook": "A new hook.", "fact": "A new fact.", "source": "NASA"}')
        self.assertEqual(t["hook"], "A new hook.")
        self.assertEqual(t["source"], "NASA")

    def test_parse_extracts_json_from_extra_text(self):
        t = parse_generated_topic('Here it is:\n{"hook": "H.", "fact": "F.", "source": ""}\nDone.')
        self.assertEqual(t["hook"], "H.")
        self.assertIn("chưa kiểm chứng", t["source"])

    def test_parse_rejects_missing_hook_or_fact(self):
        with self.assertRaises(ValueError):
            parse_generated_topic('{"hook": "", "fact": "F."}')
        with self.assertRaises(ValueError):
            parse_generated_topic('not json at all')


    def test_parse_batch_json_array(self):
        raw = json.dumps([
            {"hook": f"Hook {i}", "fact": f"Fact {i}", "source": f"Source {i}"}
            for i in range(1, 11)
        ])
        topics = parse_generated_topics(raw)
        self.assertEqual(len(topics), 10)
        self.assertEqual(topics[0]["hook"], "Hook 1")
        self.assertEqual(topics[9]["fact"], "Fact 10")
        for t in topics:
            self.assertTrue(t["ai_generated"])

    def test_parse_batch_markdown_codeblock(self):
        raw = "```json\n" + json.dumps([
            {"hook": "Hook A", "fact": "Fact A", "source": "NASA"},
            {"hook": "Hook B", "fact": "Fact B", "source": "Nature"}
        ]) + "\n```"
        topics = parse_generated_topics(raw)
        self.assertEqual(len(topics), 2)
        self.assertEqual(topics[0]["hook"], "Hook A")
        self.assertEqual(topics[1]["source"], "Nature")


class TestGenerateTopicAI(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.path = _bank_copy(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    async def test_generate_skips_duplicate_hook(self):
        duplicate = json.dumps([{"hook": "Oxford University is older than the Aztec Empire.",
                                 "fact": "Old fact.", "source": "Oxford"}])
        fresh = json.dumps([{"hook": "A brand new hook.", "fact": "A brand new fact.", "source": "NASA"}])
        stub = AsyncMock(side_effect=[duplicate, fresh])
        t = await generate_topic(path=self.path, _generate_text=stub)
        self.assertEqual(t["hook"], "A brand new hook.")
        self.assertTrue(t["ai_generated"])

    async def test_generate_topics_batch_returns_10(self):
        ten_topics = json.dumps([
            {"hook": f"Unique Hook {i}", "fact": f"Fact {i}", "source": f"Source {i}"}
            for i in range(1, 11)
        ])
        stub = AsyncMock(return_value=ten_topics)
        topics = await generate_topics(count=10, path=self.path, _generate_text=stub)
        self.assertEqual(len(topics), 10)
        self.assertEqual(topics[0]["hook"], "Unique Hook 1")
        self.assertEqual(topics[9]["hook"], "Unique Hook 10")

    async def test_consecutive_generations_exclude_previous_hooks(self):
        batch1 = json.dumps([
            {"hook": f"Batch1 Hook {i}", "fact": f"Fact {i}", "source": "NASA"}
            for i in range(1, 11)
        ])
        stub1 = AsyncMock(return_value=batch1)
        res1 = await generate_topics(count=10, path=self.path, _generate_text=stub1)
        self.assertEqual(len(res1), 10)

        mixed_batch = json.dumps([
            {"hook": "Batch1 Hook 1", "fact": "Old fact", "source": "NASA"},
            {"hook": "Batch2 Hook 1", "fact": "New fact 1", "source": "Nature"},
            {"hook": "Batch2 Hook 2", "fact": "New fact 2", "source": "Nature"},
        ])
        stub2 = AsyncMock(return_value=mixed_batch)
        res2 = await generate_topics(
            count=2,
            path=self.path,
            exclude_hooks=[t["hook"] for t in res1],
            _generate_text=stub2,
        )
        hooks2 = [t["hook"] for t in res2]
        self.assertNotIn("Batch1 Hook 1", hooks2)
        self.assertEqual(hooks2, ["Batch2 Hook 1", "Batch2 Hook 2"])

    async def test_generate_hypothesis_topics(self):
        hypo_batch = json.dumps([
            {
                "hook": "The Wow! Signal remains unexplained.",
                "fact": "In 1977, a powerful 72-second radio signal was detected at 1420 MHz.",
                "source": "Ohio State Radio Observatory / Nature",
                "topic_type": "hypothesis",
                "category": "space"
            }
        ])
        stub = AsyncMock(return_value=hypo_batch)
        topics = await generate_topics(count=1, path=self.path, _generate_text=stub, topic_type="hypothesis")
        self.assertEqual(len(topics), 1)
        self.assertEqual(topics[0]["hook"], "The Wow! Signal remains unexplained.")
        self.assertEqual(topics[0]["topic_type"], "hypothesis")
        self.assertEqual(topics[0]["category"], "space")


class TestTopicsIntegrationAndCaching(unittest.TestCase):
    def test_cache_busting_and_no_cache_headers(self):
        from fastapi.testclient import TestClient
        from main import app
        client = TestClient(app)
        res = client.get("/")
        self.assertEqual(res.status_code, 200)
        cache_control = res.headers.get("cache-control", "")
        self.assertIn("no-cache", cache_control, "GET / must send no-cache headers to prevent stale UI cache.")

        html_path = Path(__file__).resolve().parent.parent / "static" / "index.html"
        content = html_path.read_text(encoding="utf-8")
        import re
        m = re.search(r"topics\.js\?v=(\d+)", content)
        self.assertIsNotNone(m, "topics.js must have a cache-busting version query string")
        version = int(m.group(1))
        self.assertGreaterEqual(version, 21, f"topics.js version must be >= 21, found {version}")

    def test_niche_angle_seed_and_persistent_search_state(self):
        import asyncio
        import tempfile
        from services.topic_service import generate_topics, load_search_state

        captured_prompts = []

        async def fake_gen(prompt, system_instruction=None):
            captured_prompts.append(prompt)
            return json.dumps([
                {
                    "hook": "Why is the Mariana Trench still mostly unmapped?",
                    "fact": "More than eighty percent of the deep ocean floor remains unmapped in high resolution.",
                    "source": "NOAA",
                    "topic_type": "hypothesis",
                }
            ])

        with tempfile.TemporaryDirectory() as tmpdir:
            state_file = Path(tmpdir) / "topic_search_state.json"
            topics = asyncio.run(
                generate_topics(
                    count=1,
                    _generate_text=fake_gen,
                    topic_type="hypothesis",
                    niche="Deep Ocean",
                    angle="unsolved",
                    state_path=state_file,
                )
            )
            self.assertEqual(len(topics), 1)
            self.assertIn("Deep Ocean", captured_prompts[0])
            self.assertIn("unsolved mysteries", captured_prompts[0])

            # Reload state from disk (simulates server restart)
            restored = load_search_state(state_file)
            self.assertEqual(restored["last_query"]["niche"], "Deep Ocean")
            self.assertEqual(restored["last_query"]["angle"], "unsolved")
            self.assertEqual(restored["last_query"]["topic_type"], "hypothesis")
            self.assertIn("Deep Ocean", restored["recent_searches"])
            self.assertEqual(len(restored["last_generated_topics"]), 1)
            self.assertIn("why is the mariana trench still mostly unmapped?", restored["recent_hooks"])

            # Seed hook ("More like this")
            async def fake_gen_seed(prompt, system_instruction=None):
                captured_prompts.append(prompt)
                return json.dumps([
                    {
                        "hook": "What lives at Challenger Deep?",
                        "fact": "Amphipods survive pressures over 1,000 times sea-level atmospheric pressure.",
                        "source": "NOAA",
                        "topic_type": "fact",
                    }
                ])

            topics2 = asyncio.run(
                generate_topics(
                    count=1,
                    _generate_text=fake_gen_seed,
                    topic_type="fact",
                    seed_hook="Why is the Mariana Trench still mostly unmapped?",
                    state_path=state_file,
                )
            )
            self.assertEqual(len(topics2), 1)
            self.assertIn("inspired by", captured_prompts[1])

    def test_search_state_endpoint(self):
        from fastapi.testclient import TestClient
        from main import app
        client = TestClient(app)
        res = client.get("/api/topics/search-state")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["success"])
        self.assertIn("last_query", data)
        self.assertIn("recent_searches", data)
        self.assertIn("last_generated_topics", data)


if __name__ == "__main__":
    unittest.main()
