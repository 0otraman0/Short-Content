"""
proofread_service.py - Business Logic for Proofread & Fact-check ("Soát lỗi").

Scans a YouTube Shorts narration script (with pacing tags) or an .srt file,
flags proper noun/technical term, grammar, punctuation/spacing, numbers/units,
and SRT structural errors, and returns a structured correction list for user review.
Never rewrites the script on its own.
Reuses services.gemini_service (no second Gemini client, no hardcoded key/model).
"""

import json
import logging
import re
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

from services.gemini_service import format_gemini_error, generate_text

logger = logging.getLogger(__name__)

PROOFREAD_SYSTEM_INSTRUCTION = (
    "You are a meticulous English copy-editor and fact-checker for 30-90 second "
    "YouTube Shorts narration scripts (faceless mystery/science/hypothesis) and .srt caption files. "
    "You ONLY flag errors and suggest exact corrections in strict JSON. "
    "You NEVER rewrite the whole script or rephrase correct sentences."
)

VALID_SEVERITIES = ("critical", "major", "minor")
VALID_TYPES = (
    "proper_noun",
    "grammar",
    "punctuation_spacing",
    "numbers_units",
    "srt_structure",
)

_SRT_TIMESTAMP_RE = re.compile(
    r"^\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})"
)


def _ts_to_ms(h: str, m: str, s: str, ms: str) -> int:
    return ((int(h) * 3600) + (int(m) * 60) + int(s)) * 1000 + int(ms)


def parse_srt(srt_text: str) -> List[Dict[str, Any]]:
    """Parse SRT content into segments preserving raw index, timestamp line, and text."""
    if not srt_text or not srt_text.strip():
        return []

    normalized = srt_text.replace("\r\n", "\n").replace("\r", "\n")
    blocks = re.split(r"\n\s*\n", normalized.strip())
    segments: List[Dict[str, Any]] = []

    for fallback_idx, block in enumerate(blocks, start=1):
        lines = block.split("\n")
        if not lines:
            continue

        ts_line_idx = -1
        ts_match = None
        for idx, ln in enumerate(lines[:3]):
            m = _SRT_TIMESTAMP_RE.match(ln)
            if m:
                ts_line_idx = idx
                ts_match = m
                break

        if ts_match is None:
            continue

        raw_index = lines[0].strip() if ts_line_idx > 0 else str(fallback_idx)
        try:
            seg_num = int(raw_index)
        except ValueError:
            seg_num = fallback_idx

        start_ms = _ts_to_ms(*ts_match.groups()[:4])
        end_ms = _ts_to_ms(*ts_match.groups()[4:])
        timestamp_line = lines[ts_line_idx].strip()
        seg_text = "\n".join(lines[ts_line_idx + 1 :])

        segments.append(
            {
                "index": seg_num,
                "raw_index": raw_index,
                "timestamp_line": timestamp_line,
                "start_ms": start_ms,
                "end_ms": end_ms,
                "text": seg_text,
            }
        )

    return segments


def reconstruct_srt(segments: List[Dict[str, Any]]) -> str:
    """Reconstruct SRT text from parsed segments without altering timestamps or order."""
    blocks = []
    for seg in segments:
        blocks.append(f"{seg['raw_index']}\n{seg['timestamp_line']}\n{seg['text']}")
    return "\n\n".join(blocks)


def _check_srt_structure(segments: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Detect deterministic SRT structural issues: order, overlap, empty text, overly long text."""
    issues: List[Dict[str, Any]] = []
    prev_end_ms = -1
    prev_index = None

    for seg in segments:
        seg_num = seg["index"]
        start_ms = seg["start_ms"]
        end_ms = seg["end_ms"]
        seg_text = seg["text"]

        if prev_index is not None and seg_num <= prev_index:
            issues.append(
                {
                    "line": seg_num,
                    "original": seg["raw_index"],
                    "correction": str(prev_index + 1),
                    "type": "srt_structure",
                    "severity": "major",
                    "explanation": f"SRT segment number {seg_num} is out of order after segment {prev_index}.",
                }
            )
        prev_index = seg_num

        if end_ms < start_ms:
            issues.append(
                {
                    "line": seg_num,
                    "original": seg["timestamp_line"],
                    "correction": seg["timestamp_line"],
                    "type": "srt_structure",
                    "severity": "major",
                    "explanation": f"Segment {seg_num} end timestamp is earlier than start timestamp.",
                }
            )
        elif prev_end_ms > start_ms:
            issues.append(
                {
                    "line": seg_num,
                    "original": seg["timestamp_line"],
                    "correction": seg["timestamp_line"],
                    "type": "srt_structure",
                    "severity": "major",
                    "explanation": f"Segment {seg_num} overlaps with the previous segment's timestamp.",
                }
            )
        prev_end_ms = max(prev_end_ms, end_ms)

        if not seg_text.strip():
            issues.append(
                {
                    "line": seg_num,
                    "original": "",
                    "correction": "",
                    "type": "srt_structure",
                    "severity": "minor",
                    "explanation": f"Segment {seg_num} is empty.",
                }
            )
            continue

        duration_s = max(0.1, (end_ms - start_ms) / 1000.0)
        chars_per_sec = len(seg_text.strip()) / duration_s
        if duration_s >= 0.5 and chars_per_sec > 30.0 and len(seg_text.strip()) > 20:
            issues.append(
                {
                    "line": seg_num,
                    "original": seg_text.strip(),
                    "correction": seg_text.strip(),
                    "type": "srt_structure",
                    "severity": "minor",
                    "explanation": (
                        f"Segment {seg_num} text ({len(seg_text.strip())} chars in {duration_s:.1f}s) "
                        "may be too long for its time span."
                    ),
                }
            )

    return issues


def build_proofread_prompt(text: str, input_type: str, segments: Optional[List[Dict[str, Any]]] = None) -> str:
    """Build the Gemini proofread prompt with all required error types, severities, and hard rules."""
    if input_type == "srt" and segments:
        formatted_body = "\n".join(
            f"[Segment {seg['index']} | {seg['timestamp_line']}]\n{seg['text']}"
            for seg in segments
        )
        location_desc = "the integer SRT segment number (e.g. 1, 2, 3)"
    else:
        numbered_lines = [
            f"{idx}: {ln}"
            for idx, ln in enumerate(text.splitlines(), start=1)
        ]
        formatted_body = "\n".join(numbered_lines)
        location_desc = "the 1-based integer line number where the error appears"

    srt_rule = (
        "5. SRT only: segments out of order, overlapping timestamps, empty segments, "
        "text that is far too long for its time span.\n"
        if input_type == "srt"
        else ""
    )

    return (
        f"Proofread the following {'SRT caption segments' if input_type == 'srt' else 'YouTube Shorts narration script'}.\n\n"
        "ERROR TYPES TO CHECK:\n"
        "1. Proper nouns & technical terms: verify spelling of people's names, place names and "
        "scientific terms (e.g. Benjamin-Feir, Croatoan, Jatinga, bioluminescent). A wrong name is the most damaging error.\n"
        "2. Grammar: subject-verb agreement, homophones (their/there/they're, your/you're, its/it's), "
        "misplaced commas, broken sentence structure.\n"
        "3. Punctuation & spacing: hyphenated words (\"glass-flat\", \"10-story\"), stray spaces before punctuation, double spaces.\n"
        "4. Numbers & units: inconsistent numbers, wrong units, implausible figures (flag, do not silently change — "
        "a changed number is a new fact, so mark it severity \"critical\" and require user confirmation).\n"
        f"{srt_rule}\n"
        "SEVERITY LEVELS:\n"
        "- \"critical\": wrong proper noun / wrong fact / suspicious number or unit (will draw comments).\n"
        "- \"major\": grammar error that changes meaning or sounds wrong when read aloud.\n"
        "- \"minor\": punctuation / spacing / style.\n\n"
        "HARD RULES:\n"
        "- Only flag + suggest. Never rewrite the whole script, never rephrase sentences that are already correct.\n"
        "- Preserve every pacing tag verbatim (e.g. [fast], [slow], [deep], [whisper], [solemn], [shock], [pause 0.8], [urgent], [VERIFY]). "
        "Preserve the author's voice and word choices — do not \"improve\" style, only fix errors.\n"
        "- If you are unsure whether a term is wrong, flag it as severity \"minor\" with explanation \"verify this term\" "
        "instead of inventing a correction. Never guess a correction for a name.\n"
        "- Every issue must quote the exact original text and give the exact correction. No vague advice.\n"
        "- If there are no errors, return {\"issues\": []}.\n"
        "- Return STRICT JSON ONLY (no markdown fences, no prose outside JSON) with this exact schema:\n"
        "{\n"
        '  "issues": [\n'
        "    {\n"
        f'      "line": {location_desc},\n'
        '      "original": "exact substring from that line or segment",\n'
        '      "correction": "exact replacement string",\n'
        '      "type": "proper_noun" | "grammar" | "punctuation_spacing" | "numbers_units" | "srt_structure",\n'
        '      "severity": "critical" | "major" | "minor",\n'
        '      "explanation": "concise reason for the fix"\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        f"CONTENT TO PROOFREAD:\n{formatted_body}"
    )


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _normalize_type(raw_type: Any) -> str:
    val = str(raw_type or "").strip().lower().replace("-", "_").replace(" ", "_")
    mapping = {
        "proper_noun": "proper_noun",
        "proper_nouns": "proper_noun",
        "technical_term": "proper_noun",
        "technical_terms": "proper_noun",
        "name": "proper_noun",
        "grammar": "grammar",
        "homophone": "grammar",
        "punctuation": "punctuation_spacing",
        "punctuation_spacing": "punctuation_spacing",
        "spacing": "punctuation_spacing",
        "hyphenation": "punctuation_spacing",
        "numbers": "numbers_units",
        "number": "numbers_units",
        "numbers_units": "numbers_units",
        "units": "numbers_units",
        "srt": "srt_structure",
        "srt_structure": "srt_structure",
    }
    return mapping.get(val, val if val in VALID_TYPES else "grammar")


def _enforce_severity(raw_severity: Any, issue_type: str, explanation: str) -> str:
    """Enforce severity rules in code."""
    if "verify this term" in explanation.lower():
        return "minor"

    sev = str(raw_severity or "").strip().lower()
    if issue_type == "numbers_units":
        return "critical"
    if issue_type == "proper_noun":
        return "critical"
    if issue_type == "punctuation_spacing":
        return "minor"
    if sev in VALID_SEVERITIES:
        return sev
    if issue_type == "grammar":
        return "major"
    return "minor"


def _resolve_line_number(
    raw_line: Any,
    original: str,
    input_type: str,
    source_lines: List[str],
    segments: Optional[List[Dict[str, Any]]],
) -> int:
    """Resolve and validate the 1-based line number or SRT segment number."""
    try:
        parsed_line = int(raw_line)
    except (TypeError, ValueError):
        parsed_line = 0

    if input_type == "srt" and segments:
        seg_map = {seg["index"]: seg["text"] for seg in segments}
        if parsed_line in seg_map and (not original or original in seg_map[parsed_line]):
            return parsed_line
        if original:
            for seg in segments:
                if original in seg["text"]:
                    return seg["index"]
        return parsed_line if parsed_line in seg_map else segments[0]["index"]

    if 1 <= parsed_line <= len(source_lines):
        if not original or original in source_lines[parsed_line - 1]:
            return parsed_line
    if original:
        for idx, ln in enumerate(source_lines, start=1):
            if original in ln:
                return idx
    return max(1, parsed_line)


def _compute_summary(issues: List[Dict[str, Any]]) -> Dict[str, int]:
    summary = {"critical": 0, "major": 0, "minor": 0}
    for issue in issues:
        sev = issue.get("severity", "minor")
        if sev in summary:
            summary[sev] += 1
    return summary


def _parse_and_validate(
    raw_response: str,
    text: str,
    input_type: str,
    segments: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Parse Gemini JSON output, enforce severity rules, and build summary counts."""
    cleaned = _strip_json_fences(raw_response)
    data = json.loads(cleaned)
    if isinstance(data, list):
        raw_issues = data
    elif isinstance(data, dict) and isinstance(data.get("issues"), list):
        raw_issues = data["issues"]
    else:
        raise ValueError("Response JSON must be an object with an 'issues' list.")

    source_lines = text.splitlines()
    validated_issues: List[Dict[str, Any]] = []

    for item in raw_issues:
        if not isinstance(item, dict):
            continue
        original = str(item.get("original") or "")
        correction = str(item.get("correction") or "")
        explanation = str(item.get("explanation") or "").strip()
        if not original.strip() or not explanation:
            continue
        if not correction and "verify this term" not in explanation.lower():
            continue

        issue_type = _normalize_type(item.get("type"))
        severity = _enforce_severity(item.get("severity"), issue_type, explanation)
        line_num = _resolve_line_number(
            item.get("line"), original, input_type, source_lines, segments
        )

        validated_issues.append(
            {
                "line": line_num,
                "original": original,
                "correction": correction if correction else original,
                "type": issue_type,
                "severity": severity,
                "explanation": explanation,
            }
        )

    if input_type == "srt" and segments:
        structural = _check_srt_structure(segments)
        existing_keys = {(i["line"], i["original"], i["type"]) for i in validated_issues}
        for s_issue in structural:
            key = (s_issue["line"], s_issue["original"], s_issue["type"])
            if key not in existing_keys:
                validated_issues.append(s_issue)

    severity_rank = {"critical": 0, "major": 1, "minor": 2}
    validated_issues.sort(key=lambda i: (severity_rank.get(i["severity"], 3), i["line"]))

    return {
        "error": False,
        "input_type": input_type,
        "issues": validated_issues,
        "summary": _compute_summary(validated_issues),
    }


def apply_corrections(
    text: str,
    accepted_issues: List[Dict[str, Any]],
    input_type: str = "script",
) -> str:
    """Apply only user-accepted corrections to script or SRT text without touching timestamps or tags."""
    if not accepted_issues:
        return text

    if input_type == "srt":
        segments = parse_srt(text)
        if not segments:
            return text
        seg_by_index: Dict[int, List[Dict[str, Any]]] = {}
        for seg in segments:
            seg_by_index.setdefault(seg["index"], []).append(seg)

        for issue in accepted_issues:
            orig = issue.get("original", "")
            corr = issue.get("correction", "")
            if not orig or orig == corr:
                continue
            target_seg_num = issue.get("line")
            candidates = seg_by_index.get(target_seg_num, [])
            applied = False
            for seg in candidates:
                if orig in seg["text"]:
                    seg["text"] = seg["text"].replace(orig, corr, 1)
                    applied = True
                    break
            if not applied:
                for seg in segments:
                    if orig in seg["text"]:
                        seg["text"] = seg["text"].replace(orig, corr, 1)
                        break

        return reconstruct_srt(segments)

    lines = text.splitlines()
    ends_with_newline = text.endswith("\n")
    for issue in accepted_issues:
        orig = issue.get("original", "")
        corr = issue.get("correction", "")
        if not orig or orig == corr:
            continue
        line_num = issue.get("line")
        applied = False
        if isinstance(line_num, int) and 1 <= line_num <= len(lines):
            if orig in lines[line_num - 1]:
                lines[line_num - 1] = lines[line_num - 1].replace(orig, corr, 1)
                applied = True
        if not applied:
            for idx, ln in enumerate(lines):
                if orig in ln:
                    lines[idx] = ln.replace(orig, corr, 1)
                    break

    result = "\n".join(lines)
    if ends_with_newline and not result.endswith("\n"):
        result += "\n"
    return result


async def proofread(
    text: str,
    input_type: str = "script",
    generate_fn: Optional[Callable[..., Awaitable[str]]] = None,
) -> Dict[str, Any]:
    """Scan a script or SRT file for errors without modifying the input text."""
    content = text or ""
    normalized_type = (input_type or "script").strip().lower()
    if normalized_type not in ("script", "srt"):
        logger.warning("Proofread rejected: invalid input_type=%r", input_type)
        return {
            "error": True,
            "error_message": f"Loại nội dung không hợp lệ: {input_type}. Chỉ hỗ trợ 'script' hoặc 'srt'.",
            "input_type": normalized_type,
            "issues": [],
            "summary": {"critical": 0, "major": 0, "minor": 0},
        }

    logger.info(
        "Proofread requested: input_type=%s, chars=%d, lines=%d",
        normalized_type,
        len(content),
        len(content.splitlines()),
    )

    if not content.strip():
        logger.warning("Proofread rejected: empty input text")
        return {
            "error": True,
            "error_message": "Nội dung đang trống. Vui lòng nhập kịch bản hoặc phụ đề SRT để soát lỗi.",
            "input_type": normalized_type,
            "issues": [],
            "summary": {"critical": 0, "major": 0, "minor": 0},
        }

    segments = parse_srt(content) if normalized_type == "srt" else None
    if normalized_type == "srt" and not segments:
        logger.warning("Proofread rejected: SRT input has no valid timestamped segments")
        return {
            "error": True,
            "error_message": "Không tìm thấy segment phụ đề SRT hợp lệ.",
            "input_type": normalized_type,
            "issues": [],
            "summary": {"critical": 0, "major": 0, "minor": 0},
        }

    prompt = build_proofread_prompt(content, normalized_type, segments=segments)
    logger.debug("Proofread Gemini prompt:\n%s", prompt)

    caller = generate_fn or generate_text
    try:
        raw_response = await caller(
            prompt,
            system_instruction=PROOFREAD_SYSTEM_INSTRUCTION,
            temperature=0.1,
        )
        logger.info("Proofread Gemini raw response received: chars=%d", len(raw_response or ""))
        logger.debug("Proofread Gemini raw response:\n%s", raw_response)
    except Exception as exc:
        friendly = format_gemini_error(exc)
        logger.error("Proofread Gemini call failed: %s", exc, exc_info=True)
        return {
            "error": True,
            "error_message": friendly,
            "input_type": normalized_type,
            "issues": [],
            "summary": {"critical": 0, "major": 0, "minor": 0},
        }

    try:
        result = _parse_and_validate(raw_response, content, normalized_type, segments=segments)
        logger.info(
            "Proofread succeeded: input_type=%s, total_issues=%d, summary=%s",
            normalized_type,
            len(result["issues"]),
            result["summary"],
        )
        return result
    except Exception as exc:
        logger.error("Proofread JSON parse/validation failed: %s | raw=%r", exc, raw_response)
        return {
            "error": True,
            "error_message": "Gemini trả về định dạng JSON không hợp lệ. Vui lòng thử soát lỗi lại.",
            "input_type": normalized_type,
            "issues": [],
            "summary": {"critical": 0, "major": 0, "minor": 0},
        }


class ProofreadService:
    """Stateless service facade for Proofread & Fact-check."""

    @staticmethod
    async def proofread(
        text: str,
        input_type: str = "script",
        generate_fn: Optional[Callable[..., Awaitable[str]]] = None,
    ) -> Dict[str, Any]:
        return await proofread(text, input_type=input_type, generate_fn=generate_fn)
