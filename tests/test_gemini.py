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

if __name__ == "__main__":
    unittest.main()
