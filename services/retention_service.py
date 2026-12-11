"""
retention_service.py - Retention-structured script generation and validation.
"""

import json
import logging
import math
import re
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

from repositories.style_bank_repository import StyleBankRepository
from services.gemini_service import format_gemini_error, generate_text
from services.research_service import research_topic
from services.topic_service import load_topics

logger = logging.getLogger(__name__)

MIN_DURATION_SECONDS = 15
MAX_DURATION_SECONDS = 180
DEFAULT_DURATION_SECONDS = 60
WORDS_PER_SECOND = 2.3

VALID_PACING_TAGS = {
    "fast",
    "slow",
    "whisper",
    "deep",
    "shock",
    "urgent",
    "solemn",
    "loud",
    "suspense",
}
VALID_PACING_TAGS_WITH_PAUSE = VALID_PACING_TAGS | {"pause"}

RETENTION_SYSTEM_INSTRUCTION = (
    "You write verified YouTube Shorts scripts for English-speaking viewers. "
    "Use only the supplied facts. Never invent numbers, names, dates, quotes, or studies."
)

RETENTION_PROMPT_TEMPLATE = """Create a retention-structured YouTube Shorts script.

INPUT:
TOPIC: {topic}
FACTS:
{facts}
DURATION_SECONDS: {duration_seconds}
LENGTH PLAN:
{length_plan}
STYLE_ANALYSIS:
{style_analysis}

RULES:
- Write simple English at Flesch-Kincaid grade 8 or below.
- Tell a story, not a list. Sentences are short (mostly under 15 words) and concrete.
- Open with the most surprising supplied fact. Never open with "them", "it" or "this" before the viewer knows what it is.
- After the hook, give about 12 seconds of one vivid scene the viewer can picture.
- Each re-hook must be more surprising than the one before. Do not say the same idea twice.
- Hold back the best explanation for the payoff.
- End with a specific question that asks the viewer to choose or imagine.
- The script must use only the supplied facts. Never invent numbers, names, dates, quotes, or studies.
- The first sentence is the hook and must occur within the first 3 seconds. It must be a shocking true sentence: a number, paradox, or question. No greeting, intro, or delayed setup.
- The last approximately 5 seconds must be one question for the comments.
- For D < 30: use a hook, short body, and closing question. Do not add re-hooks.
- For D >= 30:
  - payoff starts at P = 0.8 x D.
  - re-hook count N = ceil(P / 20) - 1.
  - place re-hook k near k x P / (N + 1), with tolerance 4 seconds.
  - use a fact from FACTS not yet revealed, or a question that re-opens curiosity.
  - plant one open loop early and close it in the payoff.
- Use pacing tags where they fit: [fast], [slow], [deep], [whisper], [solemn], [shock], [urgent], [loud], [suspense], and [pause N].
- Existing emphasis markup *phrase* is also allowed.
- [VERIFY] is a warning marker, not a pacing tag, and may be used only for uncertain claims.
- Write numbers as digits.
- Tags are not words. Estimate speech at 2.3 words/second plus total [pause N] seconds.
- The output must be valid JSON only.

RETURN EXACT JSON:
{{
  "script": "ready-to-narrate English script with pacing tags",
  "hook": {{"type": "number|paradox|question", "text": "exact sentence from script"}},
  "rehooks": [
    {{"type": "fact|question", "text": "exact sentence from script"}}
  ]
}}

The hook and every re-hook text must be an exact sentence found in script. Do not add prose outside JSON."""

_TAG_RE = re.compile(r"\[([a-z]+)(?:\s+([0-9]+(?:\.[0-9]+)?))?\]", re.IGNORECASE)
_MARKUP_RE = re.compile(r"\[(/?[a-z]+)(?:\s+([0-9]+(?:\.[0-9]+)?))?\]|\*", re.IGNORECASE)
_NUMBER_RE = re.compile(r"\b\d+(?:,\d{3})*(?:\.\d+)?\b")
_WORD_RE = re.compile(r"[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?")


def _strip_json_fences(raw: str) -> str:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _clean_script_with_positions(script: str) -> Tuple[str, List[int]]:
    output = []
    positions = []
    cursor = 0

    def append_text(text: str, start: int) -> None:
        for offset, char in enumerate(text):
            if char.isspace():
                if output and output[-1] != " ":
                    output.append(" ")
                    positions.append(start + offset)
            else:
                output.append(char)
                positions.append(start + offset)

    for match in _MARKUP_RE.finditer(script):
        append_text(script[cursor:match.start()], cursor)
        if match.group(0) != "*":
            if output and output[-1] != " ":
                output.append(" ")
                positions.append(match.start())
        cursor = match.end()

    append_text(script[cursor:], cursor)
    cleaned = "".join(output).strip()
    if cleaned:
        leading = len("".join(output)) - len("".join(output).lstrip())
        positions = positions[leading:]
    return cleaned, positions


def _strip_pacing_markup(script: str) -> str:
    return _clean_script_with_positions(script)[0]


def _count_words(text: str) -> int:
    return len(_WORD_RE.findall(text))


def _normalize_number(value: str) -> str:
    return value.replace(",", "")


def _extract_pause_seconds(script: str) -> float:
    total = 0.0
    for tag, value in _TAG_RE.findall(script):
        if tag.lower() == "pause" and value:
            total += float(value)
    return total


def _validate_pacing_tags(script: str) -> List[str]:
    problems = []
    for tag, value in _TAG_RE.findall(script):
        normalized = tag.lower()
        if normalized == "verify":
            continue
        if normalized not in VALID_PACING_TAGS_WITH_PAUSE:
            problems.append(f"Unsupported pacing tag: [{tag}]")
        if normalized == "pause" and not value:
            problems.append("Pause tag is missing a duration.")
        if normalized != "pause" and value:
            problems.append(f"Unexpected duration on [{tag} {value}].")

    stack = []
    for match in re.finditer(r"\[(/?[a-z]+)(?:\s+[0-9]+(?:\.[0-9]+)?)?\]", script, re.IGNORECASE):
        raw_tag = match.group(1).lower()
        if raw_tag == "verify":
            continue
        if raw_tag == "pause":
            continue
        if raw_tag.startswith("/"):
            closing = raw_tag[1:]
            if not stack or stack[-1] != closing:
                problems.append(f"Unbalanced pacing tag: [/{closing}]")
            else:
                stack.pop()
        elif raw_tag in VALID_PACING_TAGS:
            stack.append(raw_tag)
    if stack:
        problems.append(f"Unclosed pacing tags: {', '.join(stack)}")
    return problems


def _sentence_position(clean_script: str, sentence: str) -> Optional[int]:
    normalized_script = re.sub(r"\s+", " ", clean_script).strip()
    normalized_sentence = re.sub(r"\s+", " ", sentence).strip()
    if not normalized_sentence or normalized_sentence not in normalized_script:
        return None
    return normalized_script.index(normalized_sentence)


def _timestamp_for_position(script: str, clean_character_position: int) -> float:
    _, positions = _clean_script_with_positions(script)
    if clean_character_position >= len(positions):
        original_position = len(script)
    else:
        original_position = positions[clean_character_position]
    before = script[:original_position]
    word_position = _count_words(_strip_pacing_markup(before))
    pause_before = sum(
        float(value)
        for tag, value in _TAG_RE.findall(script[:original_position])
        if tag.lower() == "pause" and value
    )
    return round((word_position / WORDS_PER_SECOND) + pause_before, 2)


def expected_rehook_count(duration_seconds: int) -> int:
    if duration_seconds < 30:
        return 0
    payoff_start = 0.8 * duration_seconds
    return math.ceil(payoff_start / 20) - 1


def _fact_safety_flags(script: str, facts: List[str]) -> Tuple[List[Dict[str, str]], List[str]]:
    verify_flags = []
    warnings = []

    for match in re.finditer(r"\[VERIFY\]", script, re.IGNORECASE):
        verify_flags.append({
            "type": "verify_marker",
            "text": "[VERIFY]",
            "position": str(match.start()),
        })

    fact_numbers = {
        _normalize_number(number)
        for fact in facts
        for number in _NUMBER_RE.findall(fact)
    }
    for number in _NUMBER_RE.findall(script):
        normalized = _normalize_number(number)
        if normalized not in fact_numbers:
            verify_flags.append({
                "type": "number_not_in_facts",
                "text": number,
                "position": str(script.find(number)),
            })

    if verify_flags:
        warnings.append(
            "Review required: the script contains [VERIFY] markers or numbers not present in the supplied facts."
        )
    return verify_flags, warnings


def _similarity_warnings(script: str, references: List[Dict[str, Any]]) -> List[str]:
    script_words = [word.lower() for word in _WORD_RE.findall(script)]
    warnings = []
    for reference in references:
        transcript_words = [word.lower() for word in _WORD_RE.findall(reference.get("transcript", ""))]
        for start in range(0, max(0, len(transcript_words) - 7)):
            sequence = transcript_words[start:start + 8]
            if len(sequence) < 8:
                continue
            for script_start in range(0, max(0, len(script_words) - 7)):
                if script_words[script_start:script_start + 8] == sequence:
                    warnings.append(
                        "Potential wording overlap: the script shares 8 or more consecutive words "
                        f"with {reference.get('channel', 'a Style Bank reference')}."
                    )
                    return warnings
    return warnings


def validate_retention_script(
    script: str,
    duration_seconds: int,
    hook: Dict[str, Any],
    rehooks: List[Dict[str, Any]],
    facts: List[str],
    references: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Validate a generated retention script without calling Gemini."""
    problems = []
    clean_script = _strip_pacing_markup(script)
    word_count = _count_words(clean_script)
    pause_seconds = _extract_pause_seconds(script)
    estimated_seconds = round((word_count / WORDS_PER_SECOND) + pause_seconds, 2)

    if not MIN_DURATION_SECONDS <= duration_seconds <= MAX_DURATION_SECONDS:
        problems.append(f"Duration must be between {MIN_DURATION_SECONDS} and {MAX_DURATION_SECONDS} seconds.")

    target_words = duration_seconds * WORDS_PER_SECOND
    if abs(word_count - target_words) > target_words * 0.10:
        problems.append(
            f"Word count {word_count} is outside ±10% of {target_words:.1f} words."
        )
    if abs(estimated_seconds - duration_seconds) > duration_seconds * 0.10:
        problems.append(
            f"Estimated duration {estimated_seconds:.2f}s is outside ±10% of {duration_seconds}s."
        )

    problems.extend(_validate_pacing_tags(script))

    hook_text = str(hook.get("text") or "").strip()
    hook_position = _sentence_position(clean_script, hook_text)
    if hook_position is None:
        problems.append("Hook sentence was not found in the script.")
    else:
        hook_at = _timestamp_for_position(script, hook_position)
        if not clean_script.startswith(hook_text):
            problems.append("Hook sentence is not the first sentence.")
        if hook_at > 3.0:
            problems.append(f"Hook starts at {hook_at:.2f}s, later than 3 seconds.")

    expected_count = expected_rehook_count(duration_seconds) if len(facts) > 1 else 0
    if len(rehooks) != expected_count:
        problems.append(
            f"Expected {expected_count} re-hooks for {duration_seconds}s, received {len(rehooks)}."
        )

    payoff_start = 0.8 * duration_seconds
    for index, rehook in enumerate(rehooks, start=1):
        text = str(rehook.get("text") or "").strip()
        position = _sentence_position(clean_script, text)
        if position is None:
            problems.append(f"Re-hook {index} sentence was not found in the script.")
            continue
        at = _timestamp_for_position(script, position)
        expected_at = index * payoff_start / (expected_count + 1)
        if abs(at - expected_at) > 4.0:
            problems.append(
                f"Re-hook {index} at {at:.2f}s is outside 4s of expected {expected_at:.2f}s."
            )

    if not clean_script.rstrip().endswith("?"):
        problems.append("The script must end with a question.")

    verify_flags, safety_warnings = _fact_safety_flags(script, facts)
    warnings = list(safety_warnings)
    if len(facts) == 1:
        warnings.append(
            "Only 1 verified fact is available; add more facts or reduce the duration instead of inventing re-hooks."
        )
    elif len(facts) < expected_count + 1:
        warnings.append(
            "Too few supplied facts for this duration; use a shorter duration or add more verified facts."
        )
    warnings.extend(_similarity_warnings(script, references or []))

    hooks = []
    if hook_position is not None:
        hooks.append({
            "type": str(hook.get("type") or "hook"),
            "at": round(_timestamp_for_position(script, hook_position), 2),
            "text": hook_text,
        })
    for index, rehook in enumerate(rehooks, start=1):
        position = _sentence_position(clean_script, str(rehook.get("text") or "").strip())
        if position is not None:
            hooks.append({
                "type": str(rehook.get("type") or "rehook"),
                "at": round(_timestamp_for_position(script, position), 2),
                "text": str(rehook.get("text") or "").strip(),
            })

    return {
        "valid": not problems,
        "problems": problems,
        "hooks": hooks,
        "word_count": word_count,
        "estimated_seconds": estimated_seconds,
        "verify_flags": verify_flags,
        "warnings": warnings,
    }


def parse_retention_response(raw_response: str) -> Dict[str, Any]:
    try:
        data = json.loads(_strip_json_fences(raw_response))
    except json.JSONDecodeError as exc:
        raise ValueError("Gemini trả về JSON Retention mode không hợp lệ.") from exc

    if not isinstance(data, dict):
        raise ValueError("Gemini Retention mode phải trả về một object JSON.")
    script = str(data.get("script") or "").strip()
    hook = data.get("hook")
    rehooks = data.get("rehooks")
    if not script or not isinstance(hook, dict) or not isinstance(rehooks, list):
        raise ValueError("Gemini Retention mode thiếu script, hook hoặc rehooks.")
    if not str(hook.get("text") or "").strip():
        raise ValueError("Gemini Retention mode thiếu hook text.")
    if any(not isinstance(item, dict) or not str(item.get("text") or "").strip() for item in rehooks):
        raise ValueError("Mỗi re-hook phải có text.")
    return {"script": script, "hook": hook, "rehooks": rehooks}


def _style_analysis_for_prompt(references: List[Dict[str, Any]]) -> str:
    analysis_list = []
    for reference in references:
        analysis = reference.get("analysis") or {}
        analysis_list.append({
            "hook_type": analysis.get("hook_type", ""),
            "rehook_positions_pct": [
                point.get("position_pct")
                for point in analysis.get("rehook_points", [])
                if isinstance(point, dict) and point.get("position_pct") is not None
            ],
            "open_loops": analysis.get("open_loops", []),
            "pacing_notes": analysis.get("pacing_notes", ""),
            "ending_type": analysis.get("ending_type", ""),
        })
    return json.dumps(analysis_list, ensure_ascii=False, indent=2)


def _length_plan(duration_seconds: int, fact_count: Optional[int] = None) -> str:
    """Translate timing rules into word positions, which a model can follow."""
    pause_budget = round(duration_seconds * 0.03, 1)
    total_words = round((duration_seconds - pause_budget) * WORDS_PER_SECOND)
    lines = [
        f"- Write about {total_words} words (tags not counted).",
        f"- Total of all [pause N] tags: at most {pause_budget} seconds.",
    ]
    count = expected_rehook_count(duration_seconds) if fact_count is None or fact_count > 1 else 0
    for index in range(1, count + 1):
        word = round(index * 0.8 * duration_seconds / (count + 1) * WORDS_PER_SECOND)
        lines.append(f"- Re-hook {index} starts at about word {word}.")
    return "\n".join(lines)


async def research_facts(
    topic: str,
    duration_seconds: int,
    search_fn: Optional[Callable[..., Awaitable[Dict[str, Any]]]] = None,
) -> Tuple[List[str], List[Dict[str, str]]]:
    """Look up facts with Google Search grounding. Ungrounded answers are refused."""
    wanted = expected_rehook_count(duration_seconds) + 4
    prompt = (
        f"Use Google Search to research this topic for a short video: {topic}\n"
        f"List {wanted} surprising, accurate facts from reliable sources.\n"
        "One fact per line, each line starting with '- '. Write numbers as digits. "
        "Skip anything you could not find in a source. No other text."
    )
    try:
        result = await (search_fn or generate_grounded_text)(prompt, temperature=0.2)
    except Exception as exc:
        logger.error("Retention fact research failed: %s", exc, exc_info=True)
        raise RuntimeError(format_gemini_error(exc)) from exc

    facts = [
        re.sub(r"\s*\[\d+(?:,\s*\d+)*\]", "", line.strip()[2:]).strip()
        for line in str(result.get("text") or "").splitlines()
        if line.strip().startswith(("- ", "* "))
    ]
    facts = [fact for fact in facts if fact]
    if not result.get("grounded") or len(facts) < 3:
        raise RuntimeError(
            "Không tra được đủ facts có nguồn cho chủ đề này. "
            "Hãy ghi chủ đề cụ thể hơn hoặc tự nhập facts."
        )
    sources = [
        {"title": chunk.get("title") or chunk.get("domain") or chunk["uri"], "uri": chunk["uri"]}
        for chunk in result.get("grounding_chunks", [])
        if str(chunk.get("uri", "")).startswith(("http://", "https://"))
    ]
    return facts, sources


def _build_prompt(
    topic: str,
    facts: List[str],
    duration_seconds: int,
    references: List[Dict[str, Any]],
) -> str:
    facts_text = "\n".join(f"- {fact}" for fact in facts)
    prompt = RETENTION_PROMPT_TEMPLATE.format(
        topic=topic,
        facts=facts_text,
        duration_seconds=duration_seconds,
        length_plan=_length_plan(duration_seconds, len(facts)),
        style_analysis=_style_analysis_for_prompt(references),
    )
    if len(facts) == 1:
        prompt += (
            "\nFACT LIMIT: Only 1 verified fact is available. Do not invent facts or re-hooks. "
            "Use fewer re-hooks if necessary; use only questions or curiosity gaps that remain "
            "supported by the supplied fact.\n"
        )
    return prompt


def _facts_from_topic_bank(
    topic: str,
    topic_bank_path: Optional[Path] = None,
) -> Optional[Tuple[List[str], List[Dict[str, str]]]]:
    normalized_topic = " ".join(topic.casefold().split())
    for item in load_topics(topic_bank_path):
        hook = " ".join(str(item.get("hook") or "").casefold().split())
        fact = str(item.get("fact") or "").strip()
        source = str(item.get("source") or "").strip()
        if not fact or not source:
            continue
        if normalized_topic == hook or normalized_topic == fact.casefold() or (
            hook and (normalized_topic.startswith(hook) or hook in normalized_topic)
        ):
            return [fact], [{"title": source, "uri": source}]
    return None


class RetentionService:
    """Generate and validate retention-structured scripts."""

    @staticmethod
    async def generate(
        topic: str,
        facts: List[str],
        duration_seconds: int = DEFAULT_DURATION_SECONDS,
        active_reference_ids: Optional[List[str]] = None,
        language: str = "en",
        generate_fn: Optional[Callable[..., Awaitable[str]]] = None,
        style_bank_path: Optional[Path] = None,
        research_fn: Optional[Callable[..., Awaitable[Any]]] = None,
        topic_bank_path: Optional[Path] = None,
    ) -> Dict[str, Any]:
        topic = (topic or "").strip()
        facts = [str(fact).strip() for fact in (facts or []) if str(fact).strip()]
        active_reference_ids = active_reference_ids or []

        if not topic:
            raise ValueError("Topic is required.")
        if language != "en":
            raise ValueError("Retention mode currently supports language 'en' only.")
        if not MIN_DURATION_SECONDS <= duration_seconds <= MAX_DURATION_SECONDS:
            raise ValueError(
                f"Duration must be between {MIN_DURATION_SECONDS} and {MAX_DURATION_SECONDS} seconds."
            )

        repository = StyleBankRepository(style_bank_path)
        all_references = repository.list()
        active_by_id = {
            reference["id"]: reference
            for reference in all_references
            if reference["active"]
        }
        unknown_ids = [reference_id for reference_id in active_reference_ids if reference_id not in active_by_id]
        if unknown_ids:
            raise ValueError(f"Unknown or inactive Style Bank reference IDs: {', '.join(unknown_ids)}")
        references = [active_by_id[reference_id] for reference_id in active_reference_ids]

        auto_researched = not facts
        sources: List[Dict[str, Any]] = []
        if auto_researched:
            topic_bank_match = _facts_from_topic_bank(topic, topic_bank_path)
            if topic_bank_match is not None:
                facts, sources = topic_bank_match
            else:
                facts, sources = await (research_fn or research_topic)(
                    topic,
                    expected_rehook_count(duration_seconds) + 4,
                )

        prompt = _build_prompt(topic, facts, duration_seconds, references)
        logger.info(
            "Retention generation requested: duration=%s, facts=%d, references=%d",
            duration_seconds,
            len(facts),
            len(references),
        )
        logger.debug("Retention prompt:\n%s", prompt)

        caller = generate_fn or generate_text
        try:
            raw_response = await caller(
                prompt,
                system_instruction=RETENTION_SYSTEM_INSTRUCTION,
                temperature=0.7,
            )
            logger.debug("Retention Gemini response:\n%s", raw_response)
            parsed = parse_retention_response(raw_response)
        except (ValueError, json.JSONDecodeError) as exc:
            logger.error("Retention Gemini JSON invalid: %s", exc, exc_info=True)
            raise RuntimeError("Gemini trả về JSON Retention mode không hợp lệ.") from exc
        except Exception as exc:
            logger.error("Retention Gemini call failed: %s", exc, exc_info=True)
            raise RuntimeError(format_gemini_error(exc)) from exc

        validation = validate_retention_script(
            parsed["script"],
            duration_seconds,
            parsed["hook"],
            parsed["rehooks"],
            facts,
            references,
        )

        if not validation["valid"]:
            first_parsed, first_validation = parsed, validation
            retry_prompt = (
                f"{prompt}\n\n"
                f"PREVIOUS SCRIPT:\n{parsed['script']}\n\n"
                "THE PREVIOUS RESPONSE FAILED VALIDATION. Fix only these problems:\n"
                + "\n".join(f"- {problem}" for problem in validation["problems"])
                + "\nReturn the corrected JSON only."
            )
            logger.warning("Retention validation failed; retrying once: %s", validation["problems"])
            try:
                retry_response = await caller(
                    retry_prompt,
                    system_instruction=RETENTION_SYSTEM_INSTRUCTION,
                    temperature=0.4,
                )
                logger.debug("Retention Gemini retry response:\n%s", retry_response)
                parsed = parse_retention_response(retry_response)
            except (ValueError, json.JSONDecodeError) as exc:
                logger.error("Retention retry JSON invalid: %s", exc, exc_info=True)
                raise RuntimeError("Gemini trả về JSON Retention mode không hợp lệ.") from exc
            except Exception as exc:
                logger.error("Retention retry call failed: %s", exc, exc_info=True)
                raise RuntimeError(format_gemini_error(exc)) from exc

            validation = validate_retention_script(
                parsed["script"],
                duration_seconds,
                parsed["hook"],
                parsed["rehooks"],
                facts,
                references,
            )
            if len(validation["problems"]) > len(first_validation["problems"]):
                parsed, validation = first_parsed, first_validation
            if not validation["valid"]:
                validation["warnings"].append(
                    "The generated draft still failed validation; review it carefully before use."
                )

        if auto_researched:
            validation["warnings"].insert(
                0, "Facts được lấy từ nguồn đã xác minh. Hãy mở nguồn kiểm tra trước khi lồng tiếng."
            )

        return {
            "facts_used": facts,
            "sources": sources,
            "auto_researched": auto_researched,
            "error": False,
            "script": parsed["script"],
            "hooks": validation["hooks"],
            "word_count": validation["word_count"],
            "estimated_seconds": validation["estimated_seconds"],
            "verify_flags": validation["verify_flags"],
            "warnings": validation["warnings"],
            "validation_problems": validation["problems"],
        }
