"""
style_bank_service.py - Style Bank analysis and CRUD business logic.
"""

import json
import logging
import re
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional

from repositories.style_bank_repository import StyleBankRepository
from services.gemini_service import format_gemini_error, generate_text

logger = logging.getLogger(__name__)

STYLE_ANALYSIS_SYSTEM_INSTRUCTION = (
    "You analyze YouTube Shorts scripts for retention structure only. "
    "Never copy wording from the transcript into a future script. "
    "Return strict JSON with hook_type, hook_text, rehook_points, open_loops, "
    "pacing_notes, and ending_type."
)


def _strip_json_fences(raw: str) -> str:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _quote_position_pct(transcript: str, quote: str) -> float:
    quote = quote.strip()
    quote_index = transcript.find(quote)
    if quote_index < 0:
        raise ValueError(f"Gemini trả về quote không tồn tại trong transcript: {quote!r}")

    words = re.findall(r"\S+", transcript)
    words_before = re.findall(r"\S+", transcript[:quote_index])
    if not words:
        raise ValueError("Transcript không hợp lệ.")
    return round((len(words_before) / len(words)) * 100, 2)


def parse_style_analysis(raw_response: str, transcript: str) -> Dict[str, Any]:
    """Parse and validate Gemini's structure-only Style Bank analysis."""
    try:
        analysis = json.loads(_strip_json_fences(raw_response))
    except json.JSONDecodeError as exc:
        raise ValueError("Gemini trả về phân tích Style Bank không phải JSON hợp lệ.") from exc

    if not isinstance(analysis, dict):
        raise ValueError("Phân tích Style Bank phải là một object JSON.")

    required_text_fields = ("hook_type", "hook_text", "pacing_notes", "ending_type")
    for field in required_text_fields:
        if not isinstance(analysis.get(field), str) or not analysis[field].strip():
            raise ValueError(f"Phân tích Style Bank thiếu {field}.")

    rehook_points = analysis.get("rehook_points")
    open_loops = analysis.get("open_loops")
    if not isinstance(rehook_points, list):
        raise ValueError("Phân tích Style Bank rehook_points phải là một danh sách.")
    if not isinstance(open_loops, list):
        raise ValueError("Phân tích Style Bank open_loops phải là một danh sách.")

    normalized_rehooks = []
    for point in rehook_points:
        if not isinstance(point, dict):
            raise ValueError("Mỗi re-hook phải là một object.")
        text = str(point.get("text") or "").strip()
        if not text:
            raise ValueError("Mỗi re-hook phải có nội dung.")
        normalized_rehooks.append({
            "text": text,
            "position_pct": _quote_position_pct(transcript, text),
        })

    normalized_loops = [str(item).strip() for item in open_loops if str(item).strip()]
    hook_text = analysis["hook_text"].strip()
    _quote_position_pct(transcript, hook_text)
    return {
        "hook_type": analysis["hook_type"].strip(),
        "hook_text": hook_text,
        "rehook_points": normalized_rehooks,
        "open_loops": normalized_loops,
        "pacing_notes": analysis["pacing_notes"].strip(),
        "ending_type": analysis["ending_type"].strip(),
    }


def build_style_analysis_prompt(channel: str, video_title: str, transcript: str) -> str:
    return (
        "Analyze the following reference transcript for retention STRUCTURE only.\n"
        "Do not copy its wording. Extract patterns that can teach a future scriptwriter.\n\n"
        f"CHANNEL: {channel}\n"
        f"VIDEO TITLE: {video_title}\n\n"
        "TRANSCRIPT:\n"
        f'"""{transcript}"""\n\n'
        "Return STRICT JSON ONLY with this exact shape:\n"
        "{\n"
        '  "hook_type": "short pattern label",\n'
        '  "hook_text": "EXACT quote from the transcript",\n'
        '  "rehook_points": [{"text": "EXACT quote from the transcript"}],\n'
        '  "open_loops": ["short loop pattern"],\n'
        '  "pacing_notes": "short delivery/pacing pattern",\n'
        '  "ending_type": "short ending pattern"\n'
        "}\n"
        "The hook and every re-hook text must be an exact substring of the transcript. "
        "Do not return timestamps or position_pct."
    )


class StyleBankService:
    """Stateless Style Bank service using the existing Gemini service."""

    @staticmethod
    async def add_reference(
        channel: str,
        video_title: str,
        url: str,
        transcript: str,
        generate_fn: Optional[Callable[..., Awaitable[str]]] = None,
        path: Optional[Path] = None,
    ) -> Dict[str, Any]:
        channel = (channel or "").strip()
        video_title = (video_title or "").strip()
        url = (url or "").strip()
        transcript = transcript or ""

        if not channel or not video_title:
            raise ValueError("Channel và video title là bắt buộc.")
        if not transcript.strip() or not re.search(r"[A-Za-z0-9]", transcript):
            raise ValueError("Transcript không được để trống.")

        logger.info(
            "Style Bank add requested: channel=%s, title=%s, transcript_chars=%d",
            channel,
            video_title,
            len(transcript),
        )
        prompt = build_style_analysis_prompt(channel, video_title, transcript)
        logger.debug("Style Bank analysis prompt:\n%s", prompt)

        caller = generate_fn
        if caller is None:
            caller = generate_text

        try:
            raw_response = await caller(
                prompt,
                system_instruction=STYLE_ANALYSIS_SYSTEM_INSTRUCTION,
                temperature=0.2,
            )
            logger.debug("Style Bank analysis response:\n%s", raw_response)
            analysis = parse_style_analysis(raw_response, transcript)
        except (ValueError, json.JSONDecodeError) as exc:
            logger.error("Style Bank analysis JSON invalid: %s", exc, exc_info=True)
            raise RuntimeError("Gemini trả về phân tích Style Bank không hợp lệ.") from exc
        except Exception as exc:
            logger.error("Style Bank analysis failed: %s", exc, exc_info=True)
            raise RuntimeError(format_gemini_error(exc)) from exc

        repository = StyleBankRepository(path)
        reference = {
            "channel": channel,
            "video_title": video_title,
            "url": url,
            "transcript": transcript,
            "analysis": analysis,
            "active": True,
        }
        saved = repository.add(reference)
        logger.info("Style Bank reference added: id=%s", saved["id"])
        return saved

    @staticmethod
    def list_references(active_only: bool = False, path: Optional[Path] = None) -> List[Dict[str, Any]]:
        return StyleBankRepository(path).list(active_only=active_only)

    @staticmethod
    def delete_reference(reference_id: str, path: Optional[Path] = None) -> bool:
        return StyleBankRepository(path).delete(reference_id)

    @staticmethod
    def set_active(reference_id: str, active: bool, path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
        return StyleBankRepository(path).set_active(reference_id, active)
