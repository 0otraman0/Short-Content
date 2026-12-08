"""Tests for Content Impact Score (R3.6) — stubbed Gemini, no live API calls."""

import asyncio
import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app
from services.impact_service import compute_readability_grade, compute_verdict, evaluate_impact

SAMPLE_SCRIPT = (
    "[fast]Every single person on Earth could fit inside a single sugar cube if you removed the empty space inside their atoms.[/fast]\n"
    "[pause 0.8]\n"
    "Sounds impossible, right? Yet atoms are mostly empty void.\n"
    "[whisper]But if that cube formed, it would weigh as much as the entire human race.[/whisper]\n"
    "[solemn]So what are we really made of?[/solemn]"
)


def _make_stub_json(scores, risks=None, fixes=None):
    names = ["Hook", "Clarity", "Curiosity gap", "Emotional impact", "Pacing & structure"]
    criteria = [{"name": n, "score": s, "note": f"Note for {n}"} for n, s in zip(names, scores)]
    return json.dumps({
        "criteria": criteria,
        "strengths": ["Strong opening image", "Good pacing tags"],
        "risks": risks if risks is not None else [
            {"line": "Sounds impossible, right? Yet atoms are mostly empty void.", "issue": "Slightly familiar phrasing."}
        ],
        "fixes": fixes if fixes is not None else [
            {"line": "[solemn]So what are we really made of?[/solemn]", "suggestion": "Add [pause 0.5] before 'really' for stronger lingering tension."}
        ],
    })


def test_scores_within_bounds_and_overall_is_average():
    # Include out-of-bounds scores (-2 and 15) to verify clamping to [0, 10]
    stub = AsyncMock(return_value=_make_stub_json([15, 8, -2, 7.5, 6.5]))
    result = asyncio.run(evaluate_impact(SAMPLE_SCRIPT, generate_fn=stub))

    assert result["error"] is False
    assert len(result["criteria"]) == 5
    scores = [c["score"] for c in result["criteria"]]
    for s in scores:
        assert isinstance(s, (int, float))
        assert 0.0 <= s <= 10.0

    # Clamped: [10.0, 8.0, 0.0, 7.5, 6.5] -> sum = 32.0 -> avg = 6.4
    expected_avg = round(sum(scores) / 5.0, 1)
    assert result["overall"] == expected_avg
    assert result["overall"] == 6.4
    assert isinstance(result["readability_grade"], float)


def test_verdict_bands():
    assert compute_verdict(8.0) == "Strong — ready to record"
    assert compute_verdict(9.4) == "Strong — ready to record"
    assert compute_verdict(7.9) == "Good — fix the top risks first"
    assert compute_verdict(6.0) == "Good — fix the top risks first"
    assert compute_verdict(5.9) == "Needs rework — fix hook or structure first"
    assert compute_verdict(0.0) == "Needs rework — fix hook or structure first"


def test_risks_and_fixes_reference_existing_input_lines():
    stub = AsyncMock(return_value=_make_stub_json(
        [8, 8, 8, 7, 8],
        risks=[
            {"line": "Sounds impossible, right? Yet atoms are mostly empty void.", "issue": "Could be tighter."},
            {"line": "This line does not exist in the script at all.", "issue": "Hallucinated line."},
        ],
        fixes=[
            {"line": "[solemn]So what are we really made of?[/solemn]", "suggestion": "End with a sharper open question."},
            {"line": "Another nonexistent line.", "suggestion": "Hallucinated fix."},
        ],
    ))
    result = asyncio.run(evaluate_impact(SAMPLE_SCRIPT, generate_fn=stub))

    input_lines = {ln.strip() for ln in SAMPLE_SCRIPT.splitlines() if ln.strip()}
    assert len(result["risks"]) == 1
    assert len(result["fixes"]) == 1
    for r in result["risks"]:
        assert r["line"].strip() in input_lines
    for f in result["fixes"]:
        assert f["line"].strip() in input_lines


def test_gemini_failure_and_bad_json_return_error_flag_and_no_scores():
    bad_json_stub = AsyncMock(return_value="Here is my review: not valid json at all!")
    res_bad = asyncio.run(evaluate_impact(SAMPLE_SCRIPT, generate_fn=bad_json_stub))
    assert res_bad["error"] is True
    assert "overall" not in res_bad
    assert "criteria" not in res_bad
    assert "verdict" not in res_bad

    failing_stub = AsyncMock(side_effect=RuntimeError("429 RESOURCE_EXHAUSTED"))
    res_fail = asyncio.run(evaluate_impact(SAMPLE_SCRIPT, generate_fn=failing_stub))
    assert res_fail["error"] is True
    assert "overall" not in res_fail
    assert "criteria" not in res_fail


def test_strong_hook_scores_higher_than_hook_removed():
    async def fake_gemini(prompt: str, **kwargs):
        has_hook = "single sugar cube" in prompt
        hook_score = 9.0 if has_hook else 3.0
        return _make_stub_json([hook_score, 8.0, 8.0, 8.0, 8.0], risks=[], fixes=[])

    script_without_hook = "\n".join(SAMPLE_SCRIPT.splitlines()[1:])
    with_hook = asyncio.run(evaluate_impact(SAMPLE_SCRIPT, generate_fn=fake_gemini))
    without_hook = asyncio.run(evaluate_impact(script_without_hook, generate_fn=fake_gemini))

    hook_a = next(c["score"] for c in with_hook["criteria"] if c["name"] == "Hook")
    hook_b = next(c["score"] for c in without_hook["criteria"] if c["name"] == "Hook")
    assert hook_a > hook_b
    assert with_hook["overall"] > without_hook["overall"]


def test_api_endpoint_success_and_error_handling():
    client = TestClient(app)

    empty_resp = client.post("/api/scripts/impact", json={"text": "   "})
    assert empty_resp.status_code == 400

    with patch("services.impact_service.generate_text", new=AsyncMock(return_value=_make_stub_json([9, 8, 8, 8, 8]))):
        ok_resp = client.post("/api/scripts/impact", json={"text": SAMPLE_SCRIPT})
    assert ok_resp.status_code == 200
    data = ok_resp.json()
    assert data["error"] is False
    assert data["overall"] == 8.2
    assert data["verdict"] == "Strong — ready to record"

    with patch("services.impact_service.generate_text", new=AsyncMock(return_value="{bad json")):
        err_resp = client.post("/api/scripts/impact", json={"text": SAMPLE_SCRIPT})
    assert err_resp.status_code == 502
    err_data = err_resp.json()
    assert err_data["error"] is True
    assert "overall" not in err_data


def test_readability_grade_strips_tags():
    assert compute_readability_grade("") is None
    grade = compute_readability_grade("[fast]Cats sleep all day.[/fast] [pause 0.5] Dogs run fast.")
    assert isinstance(grade, float)
    assert grade >= 0.0
