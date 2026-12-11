import asyncio
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.factcheck_service import (
    clean_pacing_tags,
    extract_and_verify_claims,
    extract_and_verify_hypotheses,
    rewrite_claim_safely,
)


class TestFactCheck(unittest.TestCase):
    def test_clean_pacing_tags(self):
        raw = "[fast]Greenland sharks live *400* years.[/fast] [pause 0.8] [whisper]Their secret is cold water.[/whisper]"
        cleaned = clean_pacing_tags(raw)
        self.assertNotIn("[fast]", cleaned)
        self.assertNotIn("[pause", cleaned)
        self.assertNotIn("*", cleaned)
        self.assertIn("Greenland sharks live 400 years.", cleaned)
        self.assertIn("Their secret is cold water.", cleaned)

    def test_grounded_claim_stays_proven(self):
        fake_json = json.dumps([
            {
                "id": "claim_1",
                "text": "Greenland sharks live 400 years.",
                "sentence": "Greenland sharks live 400 years.",
                "label": "ĐÃ CHỨNG MINH",
                "urls": ["https://invented-by-llm.example/nope"],
                "evidence": "Confirmed by radiocarbon dating study.",
                "quote": "lifespan of at least 272 years",
                "read_this_part": "Abstract",
            }
        ])
        real_url = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/real-source"
        mock_grounded = {
            "text": fake_json,
            "grounding_chunks": [{"uri": real_url, "title": "Science paper", "domain": "science.org"}],
            "grounding_supports": [
                {"segment_text": "Greenland sharks live 400 years radiocarbon", "chunk_indices": [0]}
            ],
            "web_search_queries": ["Greenland shark lifespan Science"],
            "grounded": True,
        }
        with patch("services.factcheck_service.generate_grounded_text", return_value=mock_grounded):
            res = asyncio.run(extract_and_verify_claims("Greenland sharks live 400 years."))

        self.assertTrue(res["success"])
        self.assertTrue(res["grounded"])
        self.assertIn("Google Search", res["notice"])
        self.assertEqual(res["claims"][0]["label"], "ĐÃ CHỨNG MINH")
        self.assertEqual(res["claims"][0]["urls"], [real_url])

    def test_claim_with_dead_or_invalid_url_is_downgraded(self):
        fake_json = json.dumps([
            {
                "id": "claim_1",
                "text": "Greenland sharks live 400 years.",
                "sentence": "Greenland sharks live 400 years.",
                "label": "ĐÃ CHỨNG MINH",
                "urls": ["https://invented-example.com/fake-paper", "not a url"],
                "evidence": "Model claimed it is proven.",
                "quote": "",
                "read_this_part": "",
            }
        ])
        # Grounding returned only an invalid/unusable URI -> grounded becomes False
        mock_grounded = {
            "text": fake_json,
            "grounding_chunks": [{"uri": "not-a-valid-url", "title": "", "domain": ""}],
            "grounding_supports": [],
            "web_search_queries": [],
            "grounded": True,
        }
        with patch("services.factcheck_service.generate_grounded_text", return_value=mock_grounded):
            res = asyncio.run(extract_and_verify_claims("Greenland sharks live 400 years."))

        self.assertTrue(res["success"])
        self.assertFalse(res["grounded"])
        self.assertEqual(res["claims"][0]["label"], "CHƯA RÕ")
        self.assertEqual(res["claims"][0]["urls"], [])

    def test_lookup_failure_returns_safe_result_without_crashing(self):
        with patch(
            "services.factcheck_service.generate_grounded_text",
            side_effect=RuntimeError("Đã vượt quá giới hạn lượt gọi Gemini API (429 RESOURCE_EXHAUSTED)"),
        ):
            res = asyncio.run(extract_and_verify_claims("Greenland sharks live 400 years."))

        self.assertTrue(res["success"])
        self.assertFalse(res["grounded"])
        self.assertEqual(res["claims"], [])
        self.assertIn("CHƯA RÕ", res["notice"])
        self.assertIn("429", res["notice"])

    def test_rewrite_claim_safely_mocked(self):
        with patch("services.factcheck_service.generate_text", return_value="Some researchers estimate Greenland sharks may live centuries."):
            safe_sentence = asyncio.run(
                rewrite_claim_safely("Greenland sharks live 400 years.", "Greenland sharks live 400 years.", reason="Estimate")
            )
        self.assertIn("estimate", safe_sentence.lower())

    def test_extract_and_verify_hypotheses_mocked(self):
        fake_json = json.dumps({
            "topic": "Wow! Signal",
            "type": "HYPOTHESIS",
            "established_facts": [
                {
                    "fact": "Detected in 1977 at 1420 MHz.",
                    "status": "CONFIRMED",
                    "sources": [{"url": "https://invented-by-llm.example/fake"}],
                }
            ],
            "hypotheses": [
                {
                    "name": "Comet cloud hypothesis",
                    "proposed_by": "Antonio Paris",
                    "year": "2016",
                    "support_level": "COMPETING",
                    "evidence_for": "Hydrogen cloud emission",
                    "evidence_against": "Disputed by Big Ear team",
                    "sources": [{"url": "https://invented-by-llm.example/fake-hypothesis"}],
                }
            ],
            "scientific_consensus": "OPEN_DEBATE",
            "safe_wording_for_video": ["Scientists still debate the origin."],
            "overall_verdict": "USE_WITH_CAUTION",
            "summary": "Unconfirmed origin.",
        })
        real_url = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/wow-signal"
        mock_grounded = {
            "text": fake_json,
            "grounding_chunks": [{"uri": real_url, "title": "Ohio State", "domain": "osu.edu"}],
            "grounding_supports": [],
            "web_search_queries": ["Wow signal 1977 1420 MHz"],
            "grounded": True,
        }
        with patch("services.factcheck_service.generate_grounded_text", return_value=mock_grounded):
            res = asyncio.run(extract_and_verify_hypotheses("In 1977, Big Ear detected the Wow! signal."))

        self.assertTrue(res["success"])
        self.assertTrue(res["grounded"])
        self.assertEqual(res["claims"][0]["label"], "ĐÃ CHỨNG MINH")
        self.assertEqual(res["claims"][1]["label"], "CHƯA RÕ")
        self.assertEqual(res["claims"][0]["urls"], [real_url])
        self.assertEqual(res["claims"][1]["urls"], [])


if __name__ == "__main__":
    unittest.main()
