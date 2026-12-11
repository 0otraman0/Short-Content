"""Tests for Proofread & Fact-check ("Soát lỗi") — stubbed Gemini, no live API calls."""

import asyncio
import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app
from services.proofread_service import (
    apply_corrections,
    parse_srt,
    proofread,
)

client = TestClient(app)


def test_proper_noun_benjamin_faire_flagged_critical():
    script = (
        "[fast]Scientists discovered the Benjamin Faire instability in rogue waves.[/fast]\n"
        "[pause 0.8]\n"
        "It explains how monster waves appear out of nowhere."
    )
    stub_json = json.dumps({
        "issues": [
            {
                "line": 1,
                "original": "Benjamin Faire instability",
                "correction": "Benjamin-Feir instability",
                "type": "proper_noun",
                "severity": "critical",
                "explanation": "Named after T. Brooke Benjamin and Jim E. Feir (Benjamin-Feir instability).",
            }
        ]
    })
    stub = AsyncMock(return_value=stub_json)
    result = asyncio.run(proofread(script, input_type="script", generate_fn=stub))

    assert result["error"] is False
    assert result["summary"]["critical"] == 1
    assert len(result["issues"]) == 1
    issue = result["issues"][0]
    assert issue["severity"] == "critical"
    assert issue["type"] == "proper_noun"
    assert issue["original"] == "Benjamin Faire instability"
    assert issue["correction"] == "Benjamin-Feir instability"


def test_grammar_homophone_and_commas_flagged_major():
    script = "What puzzles scientists, the most isn't just there, sheer, size."
    stub_json = json.dumps({
        "issues": [
            {
                "line": 1,
                "original": "What puzzles scientists, the most isn't just there, sheer, size",
                "correction": "What puzzles scientists the most isn't just their sheer size",
                "type": "grammar",
                "severity": "major",
                "explanation": "Remove misplaced commas and replace 'there' with possessive 'their'.",
            }
        ]
    })
    stub = AsyncMock(return_value=stub_json)
    result = asyncio.run(proofread(script, input_type="script", generate_fn=stub))

    assert result["error"] is False
    assert result["summary"]["major"] == 1
    issue = result["issues"][0]
    assert issue["severity"] == "major"
    assert "their sheer size" in issue["correction"]


def test_punctuation_spacing_hyphens_flagged_minor():
    script = "The ocean looked glass -flat before a 10 -story wave hit."
    stub_json = json.dumps({
        "issues": [
            {
                "line": 1,
                "original": "glass -flat",
                "correction": "glass-flat",
                "type": "punctuation_spacing",
                "severity": "minor",
                "explanation": "Remove stray space before hyphen in compound adjective.",
            },
            {
                "line": 1,
                "original": "10 -story",
                "correction": "10-story",
                "type": "punctuation_spacing",
                "severity": "minor",
                "explanation": "Remove stray space before hyphen in '10-story'.",
            },
        ]
    })
    stub = AsyncMock(return_value=stub_json)
    result = asyncio.run(proofread(script, input_type="script", generate_fn=stub))

    assert result["error"] is False
    assert result["summary"]["minor"] == 2
    originals = [i["original"] for i in result["issues"]]
    corrections = [i["correction"] for i in result["issues"]]
    assert "glass -flat" in originals
    assert "10 -story" in originals
    assert "glass-flat" in corrections
    assert "10-story" in corrections
    assert all(i["severity"] == "minor" for i in result["issues"])


def test_srt_timestamps_and_segment_order_unchanged_after_apply():
    srt_input = (
        "1\n"
        "00:00:00,000 --> 00:00:02,500\n"
        "The sea looked glass -flat.\n\n"
        "2\n"
        "00:00:02,500 --> 00:00:05,800\n"
        "Then the Benjamin Faire instability struck."
    )
    stub_json = json.dumps({
        "issues": [
            {
                "line": 1,
                "original": "glass -flat",
                "correction": "glass-flat",
                "type": "punctuation_spacing",
                "severity": "minor",
                "explanation": "Remove stray space before hyphen.",
            },
            {
                "line": 2,
                "original": "Benjamin Faire instability",
                "correction": "Benjamin-Feir instability",
                "type": "proper_noun",
                "severity": "critical",
                "explanation": "Correct proper noun spelling.",
            },
        ]
    })
    stub = AsyncMock(return_value=stub_json)
    result = asyncio.run(proofread(srt_input, input_type="srt", generate_fn=stub))

    assert result["error"] is False
    assert result["input_type"] == "srt"
    seg_lines = {i["original"]: i["line"] for i in result["issues"]}
    assert seg_lines["glass -flat"] == 1
    assert seg_lines["Benjamin Faire instability"] == 2

    updated_srt = apply_corrections(srt_input, result["issues"], input_type="srt")
    orig_segs = parse_srt(srt_input)
    new_segs = parse_srt(updated_srt)

    assert [s["raw_index"] for s in new_segs] == [s["raw_index"] for s in orig_segs]
    assert [s["timestamp_line"] for s in new_segs] == [s["timestamp_line"] for s in orig_segs]
    assert new_segs[0]["text"] == "The sea looked glass-flat."
    assert new_segs[1]["text"] == "Then the Benjamin-Feir instability struck."


def test_pacing_tags_survive_proofreading_unchanged():
    script = (
        "[fast]The ocean was glass -flat.[/fast]\n"
        "[pause 0.8]\n"
        "[whisper]What puzzles scientists, the most isn't just there, sheer, size.[/whisper]"
    )
    stub_json = json.dumps({
        "issues": [
            {
                "line": 1,
                "original": "glass -flat",
                "correction": "glass-flat",
                "type": "punctuation_spacing",
                "severity": "minor",
                "explanation": "Fix hyphen spacing.",
            },
            {
                "line": 3,
                "original": "there, sheer, size",
                "correction": "their sheer size",
                "type": "grammar",
                "severity": "major",
                "explanation": "Use 'their' and remove extra commas.",
            },
        ]
    })
    stub = AsyncMock(return_value=stub_json)
    result = asyncio.run(proofread(script, input_type="script", generate_fn=stub))

    assert result["error"] is False
    updated = apply_corrections(script, result["issues"], input_type="script")
    assert "[fast]" in updated and "[/fast]" in updated
    assert "[pause 0.8]" in updated
    assert "[whisper]" in updated and "[/whisper]" in updated
    assert "glass-flat" in updated
    assert "their sheer size" in updated


def test_gemini_failure_and_bad_json_return_error_flag_and_no_issues():
    sample = "A short test script."

    bad_json_stub = AsyncMock(return_value="Not valid JSON at all!")
    res_bad = asyncio.run(proofread(sample, input_type="script", generate_fn=bad_json_stub))
    assert res_bad["error"] is True
    assert res_bad["issues"] == []
    assert res_bad["summary"] == {"critical": 0, "major": 0, "minor": 0}

    failing_stub = AsyncMock(side_effect=RuntimeError("429 RESOURCE_EXHAUSTED"))
    res_fail = asyncio.run(proofread(sample, input_type="script", generate_fn=failing_stub))
    assert res_fail["error"] is True
    assert res_fail["issues"] == []
    assert res_fail["summary"] == {"critical": 0, "major": 0, "minor": 0}


def test_proofread_api_endpoint():
    empty_res = client.post("/api/scripts/proofread", json={"text": "   ", "input_type": "script"})
    assert empty_res.status_code == 400

    stub_payload = {
        "error": False,
        "input_type": "script",
        "issues": [
            {
                "line": 1,
                "original": "Benjamin Faire",
                "correction": "Benjamin-Feir",
                "type": "proper_noun",
                "severity": "critical",
                "explanation": "Fix proper noun.",
            }
        ],
        "summary": {"critical": 1, "major": 0, "minor": 0},
    }
    with patch("routers.scripts_router.ProofreadService.proofread", new=AsyncMock(return_value=stub_payload)):
        ok_res = client.post(
            "/api/scripts/proofread",
            json={"text": "Benjamin Faire instability.", "input_type": "script"},
        )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["error"] is False
    assert body["summary"]["critical"] == 1

    err_payload = {
        "error": True,
        "error_message": "Gemini failed",
        "input_type": "script",
        "issues": [],
        "summary": {"critical": 0, "major": 0, "minor": 0},
    }
    with patch("routers.scripts_router.ProofreadService.proofread", new=AsyncMock(return_value=err_payload)):
        err_res = client.post(
            "/api/scripts/proofread",
            json={"text": "Test text.", "input_type": "script"},
        )
    assert err_res.status_code == 502
    assert err_res.json()["error"] is True
    assert err_res.json()["issues"] == []
