import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

import main
from repositories.project_repository import ProjectRepository


class TestProjectPreviewPersistence(unittest.TestCase):
    def setUp(self):
        self.repo = ProjectRepository()
        self.proj = self.repo.create_project(
            title="Preview Persist Test",
            script="Greenland sharks live four hundred years.",
        )
        self.proj_id = self.proj["id"]
        self.client = TestClient(main.app)

    def tearDown(self):
        try:
            self.repo.delete_project(self.proj_id)
        except Exception:
            pass

    def test_preview_persists_in_project_and_streams_audio(self):
        fake_words = [
            type("W", (), {"word": "Greenland", "start": 0.0, "end": 0.5})(),
            type("W", (), {"word": "sharks", "start": 0.52, "end": 0.9})(),
        ]

        async def fake_synthesize(script, output_path, **kwargs):
            Path(output_path).write_bytes(b"ID3FAKE_MP3_BYTES")
            return output_path, 1.25

        with patch("routers.tts_router.check_ffmpeg", return_value=True), \
             patch("routers.tts_router.synthesize_narration", side_effect=fake_synthesize), \
             patch("routers.tts_router.get_word_timings", return_value=fake_words):
            res = self.client.post(
                "/api/tts/preview",
                json={
                    "text": "Greenland sharks live four hundred years.",
                    "preset": "mystery",
                    "scope": "full",
                    "project_id": self.proj_id,
                },
            )

        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["success"])
        self.assertIn(f"/api/projects/{self.proj_id}/preview-audio", data["audio_url"])
        self.assertEqual(data["scope"], "full")
        self.assertEqual(len(data["words"]), 2)

        # Reload project from disk/API (simulating tab switch or server restart)
        get_proj = self.client.get(f"/api/projects/{self.proj_id}")
        self.assertEqual(get_proj.status_code, 200)
        reloaded = get_proj.json()
        self.assertIn("last_preview", reloaded)
        self.assertEqual(reloaded["last_preview"]["duration"], 1.25)
        self.assertEqual(reloaded["last_preview"]["text_snapshot"], "Greenland sharks live four hundred years.")

        # Stream persisted preview audio
        audio_res = self.client.get(f"/api/projects/{self.proj_id}/preview-audio")
        self.assertEqual(audio_res.status_code, 200)
        self.assertEqual(audio_res.content, b"ID3FAKE_MP3_BYTES")

    def test_missing_or_invalid_preview_audio(self):
        res_missing = self.client.get(f"/api/projects/{self.proj_id}/preview-audio")
        self.assertEqual(res_missing.status_code, 404)

        res_invalid = self.client.get("/api/projects/bad..id/preview-audio")
        self.assertEqual(res_invalid.status_code, 400)


if __name__ == "__main__":
    unittest.main()
