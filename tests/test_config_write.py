"""Tests for comment-preserving, atomic config.yaml reads and writes."""

import difflib
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from infrastructure.config import get_config, update_config
from infrastructure.tts_providers import lock_voice
from main import app

SAMPLE_CONFIG = """\
# Global application configuration
tts:
  voice: am_michael  # active voice
  provider: kokoro
  # Chatterbox notes: local neural TTS requires GPU or patient CPU
  chatterbox:
    exaggeration: 0.7
    cfg_weight: 0.3
    device: auto
    audio_prompt_path: ''
gemini:
  model: gemini-3.5-flash-lite
audio_enhancements:
  compression: true
  male_eq: true
  deesser: true
  reverb: true
  loudnorm: true
"""


class TestConfigWrite(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp_dir = Path(self._tmp.name)
        self.cfg_path = self.tmp_dir / "config.yaml"
        self.cfg_path.write_text(SAMPLE_CONFIG, encoding="utf-8")

    def tearDown(self):
        self._tmp.cleanup()

    def test_comments_and_key_order_survive_and_only_changed_key_differs(self):
        before_lines = self.cfg_path.read_text(encoding="utf-8").splitlines()
        update_config(["tts", "voice"], "bm_daniel", config_path=self.cfg_path)
        after_text = self.cfg_path.read_text(encoding="utf-8")
        after_lines = after_text.splitlines()

        # All comments survive
        self.assertIn("# Global application configuration", after_text)
        self.assertIn("# active voice", after_text)
        self.assertIn("# Chatterbox notes: local neural TTS requires GPU or patient CPU", after_text)

        # Key order survives
        cfg = get_config(config_path=self.cfg_path)
        self.assertEqual(list(cfg.keys()), ["tts", "gemini", "audio_enhancements"])

        # Only the changed line differs
        diff_lines = [
            line
            for line in difflib.unified_diff(before_lines, after_lines, n=0)
            if (line.startswith("+") or line.startswith("-"))
            and not line.startswith("+++")
            and not line.startswith("---")
        ]
        self.assertEqual(len(diff_lines), 2)
        self.assertEqual(diff_lines[0], "-  voice: am_michael  # active voice")
        self.assertTrue(diff_lines[1].startswith("+  voice: bm_daniel"))
        self.assertIn("# active voice", diff_lines[1])

    def test_api_save_audio_enhancements_preserves_comments(self):
        with patch("routers.tts_router.get_config_path", return_value=self.cfg_path):
            res = TestClient(app).post(
                "/api/config/audio-enhancements",
                json={
                    "enhancements": {
                        "compression": False,
                        "male_eq": True,
                        "deesser": True,
                        "reverb": True,
                        "loudnorm": True,
                    }
                },
            )
        self.assertEqual(res.status_code, 200)
        after_text = self.cfg_path.read_text(encoding="utf-8")
        self.assertIn("# Global application configuration", after_text)
        self.assertIn("# Chatterbox notes: local neural TTS requires GPU or patient CPU", after_text)
        cfg = get_config(config_path=self.cfg_path)
        self.assertFalse(cfg["audio_enhancements"]["compression"])

    def test_lock_voice_preserves_comments(self):
        ok = lock_voice("en-US-GuyNeural", config_path=self.cfg_path)
        self.assertTrue(ok)
        after_text = self.cfg_path.read_text(encoding="utf-8")
        self.assertIn("# Chatterbox notes: local neural TTS requires GPU or patient CPU", after_text)
        cfg = get_config(config_path=self.cfg_path)
        self.assertEqual(cfg["tts"]["voice"], "en-US-GuyNeural")
        self.assertEqual(cfg["tts"]["provider"], "edge-tts")

    def test_invalid_value_does_not_corrupt_or_empty_file(self):
        original_text = self.cfg_path.read_text(encoding="utf-8")

        # Unserializable Python object
        with self.assertRaises(Exception):
            update_config(["tts", "voice"], object(), config_path=self.cfg_path)
        self.assertEqual(self.cfg_path.read_text(encoding="utf-8"), original_text)

        # Traversing through a scalar value
        with self.assertRaises(ValueError):
            update_config(["tts", "voice", "nested"], "x", config_path=self.cfg_path)
        self.assertEqual(self.cfg_path.read_text(encoding="utf-8"), original_text)

        # Simulated failure during os.replace leaves original file intact & non-empty
        with patch("infrastructure.config.os.replace", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                update_config(["tts", "voice"], "am_adam", config_path=self.cfg_path)
        after_fail = self.cfg_path.read_text(encoding="utf-8")
        self.assertTrue(len(after_fail) > 0)
        self.assertEqual(after_fail, original_text)
        # No leftover temp files in directory
        leftover = [p for p in self.tmp_dir.iterdir() if p.name != "config.yaml"]
        self.assertEqual(leftover, [])

    def test_get_config_caches_by_mtime(self):
        cfg1 = get_config(config_path=self.cfg_path)
        self.assertEqual(cfg1["tts"]["voice"], "am_michael")

        # Mutating returned dict does not affect cache
        cfg1["tts"]["voice"] = "mutated"
        cfg2 = get_config(config_path=self.cfg_path)
        self.assertEqual(cfg2["tts"]["voice"], "am_michael")

        # Update file and ensure mtime change invalidates cache
        time.sleep(0.02)
        update_config(["tts", "voice"], "am_onyx", config_path=self.cfg_path)
        # Force mtime bump in case filesystem granularity is coarse
        st = self.cfg_path.stat()
        os.utime(self.cfg_path, ns=(st.st_atime_ns, st.st_mtime_ns + 1_000_000))
        cfg3 = get_config(config_path=self.cfg_path)
        self.assertEqual(cfg3["tts"]["voice"], "am_onyx")
