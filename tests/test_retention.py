"""Tests for the Retention mode Style Bank."""

import asyncio
import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app
from services.style_bank_service import StyleBankService, parse_style_analysis


def _analysis_response():
    return json.dumps(
        {
            "hook_type": "paradox",
            "hook_text": "The opening hook is shocking.",
            "rehook_points": [{"text": "Later, the unexpected detail appears."}],
            "open_loops": ["A mystery planted in the opening"],
            "pacing_notes": "Fast opening, slower reveal",
            "ending_type": "open question",
        }
    )


def test_add_reference_preserves_transcript_and_extracts_rehook():
    with tempfile.TemporaryDirectory() as temp_dir:
        path = Path(temp_dir) / "style_bank.json"
        path.write_text("[]\n", encoding="utf-8")
        generate = AsyncMock(return_value=_analysis_response())

        reference = asyncio.run(
            StyleBankService.add_reference(
                channel="Test Channel",
                video_title="Test Video",
                url="https://example.com/video",
                transcript="The opening hook is shocking. Later, the unexpected detail appears. The end.",
                generate_fn=generate,
                path=path,
            )
        )

        assert reference["transcript"] == "The opening hook is shocking. Later, the unexpected detail appears. The end."
        assert reference["active"] is True
        assert reference["analysis"]["hook_type"] == "paradox"
        assert reference["analysis"]["hook_text"] == "The opening hook is shocking."
        assert reference["analysis"]["rehook_points"][0]["text"] == "Later, the unexpected detail appears."
        assert reference["analysis"]["rehook_points"][0]["position_pct"] == 41.67
        generate.assert_awaited_once()


def test_delete_and_active_filter():
    with tempfile.TemporaryDirectory() as temp_dir:
        path = Path(temp_dir) / "style_bank.json"
        path.write_text("[]\n", encoding="utf-8")
        generate = AsyncMock(return_value=_analysis_response())
        reference = asyncio.run(
            StyleBankService.add_reference(
                channel="Test",
                video_title="Test",
                url="",
                transcript="The opening hook is shocking. Later, the unexpected detail appears.",
                generate_fn=generate,
                path=path,
            )
        )

        assert StyleBankService.list_references(active_only=True, path=path)
        StyleBankService.set_active(reference["id"], False, path=path)
        assert StyleBankService.list_references(active_only=True, path=path) == []
        assert StyleBankService.delete_reference(reference["id"], path=path) is True
        assert StyleBankService.list_references(path=path) == []


def test_empty_or_invalid_transcript_is_rejected():
    with tempfile.TemporaryDirectory() as temp_dir:
        path = Path(temp_dir) / "style_bank.json"
        path.write_text("[]\n", encoding="utf-8")
        generate = AsyncMock(return_value=_analysis_response())

        try:
            asyncio.run(
                StyleBankService.add_reference(
                    channel="Test",
                    video_title="Test",
                    url="",
                    transcript="   ",
                    generate_fn=generate,
                    path=path,
                )
            )
            assert False, "Empty transcript should be rejected"
        except ValueError:
            pass
        generate.assert_not_called()


def test_bad_json_does_not_save():
    with tempfile.TemporaryDirectory() as temp_dir:
        path = Path(temp_dir) / "style_bank.json"
        generate = AsyncMock(return_value="not-json")

        with pytest.raises(RuntimeError):
            asyncio.run(
                StyleBankService.add_reference(
                    channel="Test",
                    video_title="Test",
                    url="",
                    transcript="The opening hook is shocking.",
                    generate_fn=generate,
                    path=path,
                )
            )

        assert not path.exists() or json.loads(path.read_text(encoding="utf-8")) == []


def test_gemini_failure_does_not_save():
    with tempfile.TemporaryDirectory() as temp_dir:
        path = Path(temp_dir) / "style_bank.json"
        generate = AsyncMock(side_effect=RuntimeError("Gemini unavailable"))

        with pytest.raises(RuntimeError):
            asyncio.run(
                StyleBankService.add_reference(
                    channel="Test",
                    video_title="Test",
                    url="",
                    transcript="The opening hook is shocking.",
                    generate_fn=generate,
                    path=path,
                )
            )

        assert not path.exists() or json.loads(path.read_text(encoding="utf-8")) == []


def test_hook_must_be_an_exact_transcript_quote():
    payload = json.loads(_analysis_response())
    payload["hook_text"] = "A paraphrased hook."

    with pytest.raises(ValueError):
        parse_style_analysis(
            json.dumps(payload),
            "The opening hook is shocking. Later, the unexpected detail appears.",
        )


def test_style_bank_api_add_and_list():
    client = TestClient(app)
    reference = {
        "id": "style_test",
        "channel": "Test",
        "video_title": "Test",
        "url": "",
        "transcript": "A real transcript.",
        "analysis": {
            **json.loads(_analysis_response()),
            "rehook_points": [
                {
                    "text": "Later, the unexpected detail appears.",
                    "position_pct": 41.67,
                }
            ],
        },
        "active": True,
    }

    with patch(
        "routers.style_bank_router.StyleBankService.add_reference",
        new=AsyncMock(return_value=reference),
    ):
        response = client.post(
            "/api/style-bank",
            json={
                "channel": "Test",
                "video_title": "Test",
                "url": "",
                "transcript": "A real transcript.",
            },
        )

    assert response.status_code == 200
    assert response.json()["reference"]["transcript"] == "A real transcript."
