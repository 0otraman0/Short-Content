import asyncio
import os
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.gemini_service import (
    get_gemini_client,
    get_configured_model,
    generate_text,
    suggest_next_paragraphs,
    SYSTEM_INSTRUCTION_WRITING,
)

class TestGeminiClient(unittest.TestCase):
    def test_client_init(self):
        client = get_gemini_client()
        self.assertIsNotNone(client)

    def test_configured_model(self):
        model = get_configured_model()
        self.assertIsInstance(model, str)
        self.assertTrue(len(model) > 0)

    def test_generate_text(self):
        prompt = "Write one sentence about Greenland sharks living 400 years."
        res = asyncio.run(generate_text(prompt))
        self.assertIsInstance(res, str)
        self.assertTrue(len(res) > 10)
        print("\nGemini Generated Text:\n", res)

    def test_suggest_next(self):
        script = "Greenland sharks can live for over 400 years in the freezing Arctic waters."
        options = asyncio.run(suggest_next_paragraphs(script, notes="Focus on their slow metabolism"))
        self.assertIsInstance(options, list)
        self.assertTrue(len(options) >= 1)
        print("\nSuggested next options count:", len(options))
        print("Option 1:", options[0][:80], "...")

    def test_format_gemini_error(self):
        from services.gemini_service import format_gemini_error
        err_429 = Exception("429 ResourceExhausted: quota exceeded")
        msg_429 = format_gemini_error(err_429)
        self.assertIn("429", msg_429)
        self.assertIn("Rate limit", msg_429)

        err_net = Exception("getaddrinfo failed: host not found")
        msg_net = format_gemini_error(err_net)
        self.assertIn("kết nối", msg_net)

    def test_speakability_rules_in_system_prompt(self):
        from services.gemini_service import SYSTEM_INSTRUCTION_WRITING
        self.assertIn("SPEAKABILITY & NARRATION RULES", SYSTEM_INSTRUCTION_WRITING)
        self.assertIn("Alternate short, punchy sentences", SYSTEM_INSTRUCTION_WRITING)
        self.assertIn("end of the sentence", SYSTEM_INSTRUCTION_WRITING)

    def test_outline_topic_strips_markdown_headers_and_metadata(self):
        from unittest.mock import patch
        from services.gemini_service import outline_topic

        noisy_llm_output = (
            "**TITLE:** The Terrifying Sound That Fooled Scientists\n\n"
            "**TARGET LENGTH:** ~300 words (approx. 110 seconds at a steady narration pace)\n\n"
            "---\n\n"
            "### [0-05s] Hook\n"
            "In nineteen ninety-seven, underwater microphones picked up a sound so loud and terrifying.\n\n"
            "### [05-30s] Core Mystery & Context\n"
            "Captured by the United States National Oceanic and Atmospheric Administration, the noise was dubbed The Bloop.\n\n"
            "### [30-60s] The Unexpected Twist\n"
            "Detailed seismic tracking revealed that the acoustic fingerprint matched ice-quakes.\n\n"
            "### [60-110s] Climax & Mind-Blowing Conclusion\n"
            "It wasn’t a biological beast at all, but a continent itself breaking apart."
        )

        async def fake_generate(prompt, **kwargs):
            return noisy_llm_output

        with patch("services.gemini_service.generate_text", side_effect=fake_generate):
            result = asyncio.run(outline_topic("The Bloop", target_duration=110))

        self.assertNotIn("TITLE:", result)
        self.assertNotIn("TARGET LENGTH:", result)
        self.assertNotIn("---", result)
        self.assertNotIn("###", result)
        self.assertNotIn("[0-05s]", result)
        self.assertIn("In nineteen ninety-seven", result)
        self.assertIn("The Bloop", result)
        self.assertIn("ice-quakes", result)
        self.assertIn("continent itself breaking apart", result)

    def test_is_retryable_classification(self):
        from services.gemini_service import is_retryable

        self.assertTrue(is_retryable(Exception("429 RESOURCE_EXHAUSTED")))
        self.assertTrue(is_retryable(Exception("503 Service Unavailable")))
        self.assertTrue(is_retryable(TimeoutError("request timed out")))
        self.assertTrue(is_retryable(ConnectionError("connection reset")))

        self.assertFalse(is_retryable(Exception("400 Bad Request")))
        self.assertFalse(is_retryable(Exception("401 Unauthorized")))
        self.assertFalse(is_retryable(Exception("403 PERMISSION_DENIED")))
        self.assertFalse(is_retryable(Exception("API_KEY_INVALID: invalid api key")))

    def test_generate_text_403_stops_immediately_single_call(self):
        from unittest.mock import MagicMock, patch

        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = Exception("403 PERMISSION_DENIED: invalid API key")

        with patch("services.gemini_service.get_gemini_client", return_value=mock_client), \
             patch("services.gemini_service.asyncio.sleep") as mock_sleep:
            with self.assertRaises(RuntimeError) as ctx:
                asyncio.run(generate_text("hello", max_retries=3))

        self.assertEqual(mock_client.models.generate_content.call_count, 1)
        mock_sleep.assert_not_called()
        self.assertIn("GEMINI_API_KEY", str(ctx.exception))

    def test_generate_text_429_retries_then_uses_fallback_model(self):
        from types import SimpleNamespace
        from unittest.mock import MagicMock, patch

        seen_models = []

        def fake_generate_content(model, contents, config):
            seen_models.append(model)
            if model == "gemini-flash-lite-latest":
                raise Exception("429 RESOURCE_EXHAUSTED")
            return SimpleNamespace(text="Fallback model succeeded!")

        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = fake_generate_content

        async def fast_sleep(_seconds):
            return None

        with patch("services.gemini_service.get_gemini_client", return_value=mock_client), \
             patch("services.gemini_service.get_configured_model", return_value="gemini-flash-lite-latest"), \
             patch("services.gemini_service.asyncio.sleep", side_effect=fast_sleep):
            result = asyncio.run(generate_text("hello", max_retries=2))

        self.assertEqual(result, "Fallback model succeeded!")
        self.assertEqual(seen_models, ["gemini-flash-lite-latest", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"])

    def test_generate_text_empty_response_still_raises(self):
        from types import SimpleNamespace
        from unittest.mock import MagicMock, patch

        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = SimpleNamespace(text="")

        with patch("services.gemini_service.get_gemini_client", return_value=mock_client):
            with self.assertRaises(RuntimeError) as ctx:
                asyncio.run(generate_text("hello", max_retries=3))

        self.assertIn("rỗng", str(ctx.exception))
        self.assertEqual(mock_client.models.generate_content.call_count, 1)

    def test_generate_grounded_text_extracts_metadata(self):
        from types import SimpleNamespace
        from unittest.mock import MagicMock, patch
        from services.gemini_service import generate_grounded_text

        fake_response = SimpleNamespace(
            text="Greenland sharks live over 400 years.",
            candidates=[
                SimpleNamespace(
                    grounding_metadata=SimpleNamespace(
                        web_search_queries=["Greenland shark lifespan Science"],
                        grounding_chunks=[
                            SimpleNamespace(
                                web=SimpleNamespace(
                                    uri="https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc",
                                    title="Eye lens radiocarbon reveals centuries-long lifespan",
                                    domain="science.org",
                                )
                            )
                        ],
                        grounding_supports=[
                            SimpleNamespace(
                                segment=SimpleNamespace(text="Greenland sharks live over 400 years."),
                                grounding_chunk_indices=[0],
                            )
                        ],
                    )
                )
            ],
        )

        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = fake_response

        with patch("services.gemini_service.get_gemini_client", return_value=mock_client):
            res = asyncio.run(generate_grounded_text("Check Greenland shark lifespan"))

        self.assertTrue(res["grounded"])
        self.assertEqual(res["text"], "Greenland sharks live over 400 years.")
        self.assertEqual(len(res["grounding_chunks"]), 1)
        self.assertEqual(res["grounding_chunks"][0]["domain"], "science.org")
        self.assertEqual(res["web_search_queries"], ["Greenland shark lifespan Science"])
        self.assertEqual(res["grounding_supports"][0]["chunk_indices"], [0])

        # Verify google_search tool was passed in config
        call_kwargs = mock_client.models.generate_content.call_args.kwargs
        self.assertTrue(call_kwargs["config"].tools[0].google_search is not None)

    def test_generate_grounded_text_without_metadata_marks_ungrounded(self):
        from types import SimpleNamespace
        from unittest.mock import MagicMock, patch
        from services.gemini_service import generate_grounded_text

        fake_response = SimpleNamespace(text="Plain answer", candidates=[])
        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = fake_response

        with patch("services.gemini_service.get_gemini_client", return_value=mock_client):
            res = asyncio.run(generate_grounded_text("Check something"))

        self.assertFalse(res["grounded"])
        self.assertEqual(res["grounding_chunks"], [])

    def test_auto_pace_uses_pacing_system_instruction_and_temp_0_2(self):
        from unittest.mock import AsyncMock, patch
        from services.gemini_service import SYSTEM_INSTRUCTION_PACING, auto_pace

        mock_gen = AsyncMock(return_value="[fast]Hello world.[/fast]")
        with patch("services.gemini_service.generate_text", mock_gen):
            res = asyncio.run(auto_pace("Hello world."))

        self.assertEqual(res, "[fast]Hello world.[/fast]")
        call_kwargs = mock_gen.call_args.kwargs
        self.assertEqual(call_kwargs["system_instruction"], SYSTEM_INSTRUCTION_PACING)
        self.assertEqual(call_kwargs["temperature"], 0.2)
        prompt_sent = mock_gen.call_args.args[0]
        for tag in ("[fast]", "[slow]", "[pause", "[whisper]", "[deep]", "[shock]", "[urgent]", "[solemn]", "[loud]"):
            self.assertIn(tag, prompt_sent)

    def test_rewrite_draft_omits_duplicated_speakability_rules(self):
        from unittest.mock import AsyncMock, patch
        from services.gemini_service import rewrite_draft

        mock_gen = AsyncMock(return_value="Rewritten script.")
        with patch("services.gemini_service.generate_text", mock_gen):
            res = asyncio.run(rewrite_draft("Raw draft text.", target_duration=60))

        self.assertEqual(res, "Rewritten script.")
        prompt_sent = mock_gen.call_args.args[0]
        self.assertNotIn("musical rhythm", prompt_sent)
        self.assertNotIn("em-dashes", prompt_sent)
        self.assertNotIn("twenty-five hundred", prompt_sent)
        self.assertNotIn("end of the sentence", prompt_sent)

if __name__ == "__main__":
    unittest.main()
