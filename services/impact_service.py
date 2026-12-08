"""
impact_service.py - Business Logic for Content Impact Score evaluation.

Evaluates a YouTube Shorts narration script (with pacing tags) for hook strength,
clarity, curiosity gap, emotional impact, and pacing/structure.
Evaluation only — never modifies or rewrites the script text.
Reuses services.gemini_service (no second Gemini client, no hardcoded key/model).
"""

import json
import logging
import re
from typing import Any, Awaitable, Callable, Dict, List, Optional

from services.gemini_service import format_gemini_error, generate_text

logger = logging.getLogger(__name__)

CRITERIA_NAMES = (
    "Hook",
    "Clarity",
    "Curiosity gap",
    "Emotional impact",
    "Pacing & structure",
)

IMPACT_SYSTEM_INSTRUCTION = (
    "You are an expert YouTube Shorts retention analyst for 30-70 second English "
    "faceless mystery and hypothesis narration scripts. "
    "You ONLY evaluate scripts and return strict JSON. You NEVER rewrite the script."
)

_TAG_PATTERN = re.compile(r"\[/?[a-zA-Z]+(?:\s+[^\]]+)?\]")
_WORD_PATTERN = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")
_SENTENCE_SPLIT = re.compile(r"[.!?]+")


def _count_syllables(word: str) -> int:
    """Estimate English syllable count for Flesch-Kincaid grade level."""
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 0
    if len(w) <= 3:
        return 1
    w = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", w)
    w = re.sub(r"^y", "", w)
    groups = re.findall(r"[aeiouy]{1,2}", w)
    return max(1, len(groups))


def compute_readability_grade(text: str) -> Optional[float]:
    """Compute Flesch-Kincaid Grade Level after stripping pacing tags and emphasis markers."""
    if not text or not text.strip():
        return None
    cleaned = _TAG_PATTERN.sub(" ", text).replace("*", " ")
    words = _WORD_PATTERN.findall(cleaned)
    if not words:
        return None
    sentences = [s for s in _SENTENCE_SPLIT.split(cleaned) if _WORD_PATTERN.search(s)]
    sentence_count = max(1, len(sentences))
    syllable_count = sum(_count_syllables(w) for w in words)
    grade = 0.39 * (len(words) / sentence_count) + 11.8 * (syllable_count / len(words)) - 15.59
    return round(max(0.0, grade), 1)


def compute_verdict(overall: float) -> str:
    """Map overall score (0-10) to fixed Shorts readiness verdict band."""
    if overall >= 8.0:
        return "Strong — ready to record"
    if overall >= 6.0:
        return "Good — fix the top risks first"
    return "Needs rework — fix hook or structure first"


def build_impact_prompt(text: str) -> str:
    """Build the Gemini evaluation prompt embedding the 5-criterion rubric and hard rules."""
    return (
        "Evaluate the following YouTube Shorts narration script (30-70s English faceless mystery/hypothesis).\n\n"
        "SCORING RUBRIC (score each criterion 0-10, integer or 1 decimal):\n"
        "1. Hook (0-10): does the first sentence stop the scroll within 2 seconds? Is there a vivid image, a shock, or a question?\n"
        "2. Clarity (0-10): can a general audience follow every line? Flag rare words, jargon and long sentences.\n"
        "3. Curiosity gap (0-10): does the script open a question the viewer must stay to answer? Is the answer delayed, not given away early?\n"
        "4. Emotional impact (0-10): awe, tension, wonder, unease — does the viewer FEEL something, or just receive information?\n"
        "5. Pacing & structure (0-10): hook -> facts -> twist -> open ending. Any dead spot, repetition, or part that drags? Does the length fit a 30-70s Short?\n\n"
        "HARD RULES:\n"
        "- Score the script as written, pacing tags included (e.g. [fast], [slow], [deep], [whisper], [solemn], [shock], [pause 0.8], [urgent], [VERIFY]). Tags count toward pacing (a [pause] or [whisper] in the right place is a plus).\n"
        "- Every risk and fix MUST quote the exact line from the script it refers to. No vague advice (e.g. 'make it more engaging') — each fix must name what to change in that specific line, concrete enough to apply in one edit.\n"
        "- Never invent facts about the script. Never rewrite the script.\n"
        "- Return STRICT JSON ONLY (no markdown fences, no prose outside JSON) with this exact schema:\n"
        "{\n"
        '  "criteria": [\n'
        '    {"name": "Hook", "score": 0, "note": "one concise sentence"},\n'
        '    {"name": "Clarity", "score": 0, "note": "one concise sentence"},\n'
        '    {"name": "Curiosity gap", "score": 0, "note": "one concise sentence"},\n'
        '    {"name": "Emotional impact", "score": 0, "note": "one concise sentence"},\n'
        '    {"name": "Pacing & structure", "score": 0, "note": "one concise sentence"}\n'
        "  ],\n"
        '  "strengths": ["up to 3 short strings"],\n'
        '  "risks": [{"line": "exact script line", "issue": "specific risk"}],\n'
        '  "fixes": [{"line": "exact script line", "suggestion": "concrete one-edit change"}]\n'
        "}\n\n"
        f"SCRIPT TO EVALUATE:\n{text}"
    )


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _match_script_line(quoted: str, script_lines: List[str]) -> Optional[str]:
    """Match a quoted line to an exact non-empty line in the input script."""
    if not quoted or not isinstance(quoted, str):
        return None
    q = quoted.strip()
    if not q:
        return None
    for line in script_lines:
        if line == q:
            return line
    for line in script_lines:
        if line.strip() == q:
            return line
    q_lower = q.lower()
    for line in script_lines:
        if q_lower in line.lower() or line.strip().lower() in q_lower:
            return line
    return None


def _parse_and_validate(raw_response: str, script_text: str) -> Dict[str, Any]:
    """Parse Gemini JSON output, enforce 0-10 bounds, compute overall & verdict, and verify quoted lines."""
    cleaned = _strip_json_fences(raw_response)
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("Response JSON must be an object.")

    raw_criteria = data.get("criteria")
    if not isinstance(raw_criteria, list) or len(raw_criteria) != 5:
        raise ValueError("Response must contain exactly 5 criteria.")

    criteria: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_criteria):
        if not isinstance(item, dict):
            raise ValueError(f"Criterion {idx} must be an object.")
        score_val = item.get("score")
        if isinstance(score_val, bool) or not isinstance(score_val, (int, float)):
            raise ValueError(f"Criterion {idx} score must be a number.")
        score = round(max(0.0, min(10.0, float(score_val))), 1)
        name = str(item.get("name") or CRITERIA_NAMES[idx]).strip()
        note = str(item.get("note") or "").strip()
        criteria.append({"name": name, "score": score, "note": note})

    overall = round(sum(c["score"] for c in criteria) / 5.0, 1)
    verdict = compute_verdict(overall)

    raw_strengths = data.get("strengths") or []
    strengths = [str(s).strip() for s in raw_strengths if str(s).strip()][:3]

    script_lines = [ln for ln in script_text.splitlines() if ln.strip()]

    risks: List[Dict[str, str]] = []
    for r in (data.get("risks") or []):
        if not isinstance(r, dict):
            continue
        matched_line = _match_script_line(r.get("line", ""), script_lines)
        issue = str(r.get("issue") or "").strip()
        if matched_line and issue:
            risks.append({"line": matched_line, "issue": issue})
        if len(risks) >= 3:
            break

    fixes: List[Dict[str, str]] = []
    for f in (data.get("fixes") or []):
        if not isinstance(f, dict):
            continue
        matched_line = _match_script_line(f.get("line", ""), script_lines)
        suggestion = str(f.get("suggestion") or "").strip()
        if matched_line and suggestion:
            fixes.append({"line": matched_line, "suggestion": suggestion})
        if len(fixes) >= 3:
            break

    return {
        "error": False,
        "overall": overall,
        "verdict": verdict,
        "criteria": criteria,
        "strengths": strengths,
        "risks": risks,
        "fixes": fixes,
        "readability_grade": compute_readability_grade(script_text),
    }


async def evaluate_impact(
    text: str,
    generate_fn: Optional[Callable[..., Awaitable[str]]] = None,
) -> Dict[str, Any]:
    """Evaluate a Shorts script's impact without modifying the script text."""
    script_text = text or ""
    lines_count = len([ln for ln in script_text.splitlines() if ln.strip()])
    logger.info("Impact evaluation requested: chars=%d, non_empty_lines=%d", len(script_text), lines_count)

    if not script_text.strip():
        logger.warning("Impact evaluation rejected: empty script text")
        return {
            "error": True,
            "error_message": "Kịch bản đang trống. Vui lòng nhập nội dung để đánh giá.",
            "readability_grade": None,
        }

    prompt = build_impact_prompt(script_text)
    logger.debug("Impact evaluation Gemini prompt:\n%s", prompt)

    caller = generate_fn or generate_text
    try:
        raw_response = await caller(prompt, system_instruction=IMPACT_SYSTEM_INSTRUCTION)
        logger.info("Impact evaluation Gemini raw response received: chars=%d", len(raw_response or ""))
        logger.debug("Impact evaluation Gemini raw response:\n%s", raw_response)
    except Exception as exc:
        friendly = format_gemini_error(exc)
        logger.error("Impact evaluation Gemini call failed: %s", exc, exc_info=True)
        return {
            "error": True,
            "error_message": friendly,
            "readability_grade": compute_readability_grade(script_text),
        }

    try:
        result = _parse_and_validate(raw_response, script_text)
        logger.info(
            "Impact evaluation succeeded: overall=%.1f, verdict=%s, risks=%d, fixes=%d",
            result["overall"],
            result["verdict"],
            len(result["risks"]),
            len(result["fixes"]),
        )
        return result
    except Exception as exc:
        logger.error("Impact evaluation JSON parse/validation failed: %s | raw=%r", exc, raw_response)
        return {
            "error": True,
            "error_message": "Gemini trả về định dạng JSON không hợp lệ. Vui lòng thử đánh giá lại.",
            "readability_grade": compute_readability_grade(script_text),
        }


class ImpactService:
    """Stateless service facade for Content Impact Score."""

    @staticmethod
    async def evaluate_impact(
        text: str,
        generate_fn: Optional[Callable[..., Awaitable[str]]] = None,
    ) -> Dict[str, Any]:
        return await evaluate_impact(text, generate_fn=generate_fn)
