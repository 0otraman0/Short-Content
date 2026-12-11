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
from services.retention_service import (
    RetentionService,
    _build_prompt,
    expected_rehook_count,
    parse_retention_response,
    validate_retention_script,
)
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


def _valid_retention_response(duration_seconds):
    hook = "Could a shark live 400 years?"
    rehook_count = expected_rehook_count(duration_seconds)
    rehook_texts = [
        f"But could the truth be stranger than we expected {index}?"
        for index in range(1, rehook_count + 1)
    ]
    payoff = 0.8 * duration_seconds
    target_words = round(duration_seconds * 2.3)
    words = hook.split()
    current = len(words)
    filler_words = ["A", "new", "detail", "makes", "the", "mystery", "deeper"]

    for index, rehook in enumerate(rehook_texts, start=1):
        target_position = round(index * payoff / (rehook_count + 1) * 2.3)
        filler_count = max(0, target_position - current)
        for filler_index in range(filler_count):
            words.append(filler_words[filler_index % len(filler_words)])
        words.extend(rehook.split())
        current = len(words)

    closing = "Could this mystery change everything?"
    final_fill = max(0, target_words - current - len(closing.split()))
    for filler_index in range(final_fill):
        words.append(filler_words[filler_index % len(filler_words)])
    words.extend(closing.split())
    script = " ".join(words)

    return {
        "script": script,
        "hook": {"type": "question", "text": hook},
        "rehooks": [
            {"type": "question", "text": text}
            for text in rehook_texts
        ],
    }


@pytest.mark.parametrize(
    ("duration", "expected_rehooks"),
    [(15, 0), (30, 1), (60, 2), (180, 7)],
)
def test_retention_structure_scales_with_duration(duration, expected_rehooks):
    response = _valid_retention_response(duration)
    result = validate_retention_script(
        response["script"],
        duration,
        response["hook"],
        response["rehooks"],
        ["A shark can live 400 years.", "Greenland sharks live in cold water."],
    )

    assert result["valid"], result["problems"]
    assert len(result["hooks"]) == expected_rehooks + 1
    assert result["word_count"] >= duration * 2.3 * 0.90
    assert result["word_count"] <= duration * 2.3 * 1.10
    assert result["estimated_seconds"] >= duration * 0.90
    assert result["estimated_seconds"] <= duration * 1.10


def test_missing_rehook_fails_validation():
    response = _valid_retention_response(60)
    result = validate_retention_script(
        response["script"],
        60,
        response["hook"],
        response["rehooks"][:1],
        ["A shark can live 400 years.", "Sharks can live in cold water."],
    )
    assert result["valid"] is False
    assert any("Expected 2 re-hooks" in problem for problem in result["problems"])


def test_one_fact_does_not_require_invented_rehooks():
    response = _valid_retention_response(60)
    result = validate_retention_script(
        response["script"],
        60,
        response["hook"],
        [],
        ["A shark can live 400 years."],
    )

    assert result["valid"] is True
    assert any("Only 1 verified fact" in warning for warning in result["warnings"])


def test_wrong_length_fails_validation():
    response = _valid_retention_response(60)
    short_script = " ".join(response["script"].split()[:40])
    result = validate_retention_script(
        short_script,
        60,
        response["hook"],
        response["rehooks"],
        ["A shark can live 400 years."],
    )
    assert result["valid"] is False
    assert any("Word count" in problem for problem in result["problems"])


def test_invented_number_and_verify_marker_are_flagged():
    response = _valid_retention_response(30)
    script = response["script"].replace("400 years", "777 years", 1)
    script = script.replace("Could", "[VERIFY] Could", 1)
    result = validate_retention_script(
        script,
        30,
        response["hook"],
        response["rehooks"],
        ["A shark can live 400 years."],
    )

    assert any(flag["type"] == "verify_marker" for flag in result["verify_flags"])
    assert any(flag["text"] == "777" for flag in result["verify_flags"])
    assert any("Review required" in warning for warning in result["warnings"])


def test_bad_json_and_gemini_failure_return_no_script():
    with pytest.raises(RuntimeError):
        asyncio.run(
            RetentionService.generate(
                topic="A shark mystery",
                facts=["A shark can live 400 years."],
                duration_seconds=30,
                generate_fn=AsyncMock(return_value="not-json"),
            )
        )

    with pytest.raises(RuntimeError):
        asyncio.run(
            RetentionService.generate(
                topic="A shark mystery",
                facts=["A shark can live 400 years."],
                duration_seconds=30,
                generate_fn=AsyncMock(side_effect=RuntimeError("Gemini unavailable")),
            )
        )


def test_validation_retry_once_then_returns_warnings():
    first = _valid_retention_response(60)
    first["rehooks"] = first["rehooks"][:1]
    second = _valid_retention_response(60)
    generate = AsyncMock(
        side_effect=[
            json.dumps(first),
            json.dumps(second),
        ]
    )

    result = asyncio.run(
        RetentionService.generate(
            topic="A shark mystery",
            facts=[
                "A shark can live 400 years.",
                "Greenland sharks live in cold water.",
                "Greenland sharks grow slowly.",
            ],
            duration_seconds=60,
            generate_fn=generate,
        )
    )

    assert result["error"] is False
    assert len(result["hooks"]) == 3
    assert generate.await_count == 2


def test_style_prompt_uses_analysis_only_and_not_transcripts():
    reference = {
        "analysis": {
            "hook_type": "paradox",
            "hook_text": "SECRET EXACT HOOK",
            "rehook_points": [{"text": "SECRET EXACT REHOOK", "position_pct": 33.3}],
            "open_loops": ["loop"],
            "pacing_notes": "fast",
            "ending_type": "question",
        },
        "transcript": "SECRET TRANSCRIPT CONTENT",
    }
    prompt = _build_prompt("topic", ["fact"], 60, [reference])

    assert "SECRET TRANSCRIPT CONTENT" not in prompt
    assert "SECRET EXACT HOOK" not in prompt
    assert "SECRET EXACT REHOOK" not in prompt
    assert '"hook_type": "paradox"' in prompt
    assert '"rehook_positions_pct"' in prompt
    assert "33.3" in prompt
    assert "FACT LIMIT" in prompt
    assert "Re-hook 1 starts" not in prompt


def test_transcript_overlap_returns_warning():
    response = _valid_retention_response(30)
    overlap = "one two three four five six seven eight"
    response["script"] = f"{overlap}. {response['script']}"
    result = validate_retention_script(
        response["script"],
        30,
        response["hook"],
        response["rehooks"],
        ["A shark can live 400 years."],
        [{"channel": "Reference", "transcript": overlap}],
    )
    assert any("8 or more consecutive words" in warning for warning in result["warnings"])


def test_retention_endpoint_returns_structured_draft():
    client = TestClient(app)
    generated = {
        "error": False,
        "script": "Could a shark live 400 years? Could this mystery change everything?",
        "hooks": [{"type": "question", "at": 2.61, "text": "Could a shark live 400 years?"}],
        "word_count": 12,
        "estimated_seconds": 5.22,
        "verify_flags": [],
        "warnings": [],
        "validation_problems": [],
    }

    with patch(
        "routers.scripts_router.RetentionService.generate",
        new=AsyncMock(return_value=generated),
    ):
        response = client.post(
            "/api/scripts/generate-retention",
            json={
                "topic": "A shark mystery",
                "facts": ["A shark can live 400 years."],
                "duration_seconds": 30,
                "active_reference_ids": [],
                "language": "en",
            },
        )

    assert response.status_code == 200
    assert response.json()["script"] == generated["script"]
    assert response.json()["hooks"][0]["at"] == 2.61


@pytest.mark.parametrize(
    "payload",
    [
        {"topic": "A shark mystery", "facts": ["fact"], "duration_seconds": 14},
        {"topic": "A shark mystery", "facts": ["fact"], "duration_seconds": 181},
        {"topic": "", "facts": []},
    ],
)
def test_retention_endpoint_rejects_invalid_input(payload):
    client = TestClient(app)
    response = client.post("/api/scripts/generate-retention", json=payload)
    assert response.status_code == 422


def test_retention_endpoint_maps_service_errors():
    client = TestClient(app)
    with patch(
        "routers.scripts_router.RetentionService.generate",
        new=AsyncMock(side_effect=ValueError("Unknown or inactive Style Bank reference IDs")),
    ):
        invalid = client.post(
            "/api/scripts/generate-retention",
            json={
                "topic": "A shark mystery",
                "facts": ["fact"],
                "duration_seconds": 60,
                "active_reference_ids": ["missing"],
            },
        )
    assert invalid.status_code == 400

    with patch(
        "routers.scripts_router.RetentionService.generate",
        new=AsyncMock(side_effect=RuntimeError("Gemini JSON invalid")),
    ):
        failed = client.post(
            "/api/scripts/generate-retention",
            json={
                "topic": "A shark mystery",
                "facts": ["fact"],
                "duration_seconds": 60,
            },
        )
    assert failed.status_code == 502
    assert "script" not in failed.json()


def test_empty_facts_use_matching_topic_bank_entry_without_search():
    response = _valid_retention_response(30)
    research = AsyncMock()
    generate = AsyncMock(return_value=json.dumps(response))

    with tempfile.TemporaryDirectory() as temp_dir:
        topic_bank_path = Path(temp_dir) / "topics.json"
        topic_bank_path.write_text(json.dumps([{
            "id": "01",
            "hook": "A day on Venus is longer than a year.",
            "fact": "One spin of Venus takes 243 Earth days, but one orbit around the Sun takes only 225 Earth days.",
            "source": "Nature Astronomy",
            "status": "unused",
        }]), encoding="utf-8")

        result = asyncio.run(RetentionService.generate(
            topic="A day on Venus is longer than a year.",
            facts=[],
            duration_seconds=30,
            generate_fn=generate,
            research_fn=research,
            topic_bank_path=topic_bank_path,
        ))

    assert result["auto_researched"] is True
    assert result["facts_used"] == [
        "One spin of Venus takes 243 Earth days, but one orbit around the Sun takes only 225 Earth days."
    ]
    assert result["sources"] == [{"title": "Nature Astronomy", "uri": "Nature Astronomy"}]
    research.assert_not_awaited()


def test_empty_facts_without_topic_bank_match_use_verified_research():
    response = _valid_retention_response(30)
    research = AsyncMock(return_value=(["A verified fact."], [{
        "title": "nasa.gov",
        "uri": "https://nasa.gov/a",
        "quotes": ["A verified quote from the page."],
    }]))
    generate = AsyncMock()

    with tempfile.TemporaryDirectory() as temp_dir:
        topic_bank_path = Path(temp_dir) / "topics.json"
        topic_bank_path.write_text(json.dumps([{
            "id": "01",
            "hook": "A different topic",
            "fact": "A different verified fact.",
            "source": "Example",
            "status": "unused",
        }]), encoding="utf-8")

        result = asyncio.run(RetentionService.generate(
            topic="An unknown topic",
            facts=[],
            duration_seconds=30,
            generate_fn=AsyncMock(return_value=json.dumps(response)),
            research_fn=research,
            topic_bank_path=topic_bank_path,
        ))

    assert result["facts_used"] == ["A verified fact."]
    assert result["sources"][0]["quotes"] == ["A verified quote from the page."]
    research.assert_awaited_once()


def test_failed_research_gives_no_script():
    generate = AsyncMock()
    with pytest.raises(RuntimeError):
        asyncio.run(RetentionService.generate(
            topic="An unknown topic",
            facts=[],
            duration_seconds=30,
            generate_fn=generate,
            research_fn=AsyncMock(side_effect=RuntimeError("no sources")),
        ))
    generate.assert_not_awaited()
