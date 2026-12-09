"""
pacing_service.py - Script pacing markup parser and segment splitter.
Part of 3-Layer Architecture (Services Layer).
"""

from dataclasses import dataclass
from pathlib import Path
import re
from typing import Dict, List, Optional, Union

from infrastructure.config import get_config

BASE_DIR = Path(__file__).resolve().parent.parent

@dataclass
class SpeechSegment:
    text: str
    rate: str = "+0%"
    pitch: str = "+0Hz"
    volume: str = "+0%"
    is_whisper: bool = False
    is_emphasis: bool = False

@dataclass
class PauseSegment:
    duration: float

Segment = Union[SpeechSegment, PauseSegment]

# Default Presets as specified in SPEC (R2.7)
DEFAULT_PRESETS = {
    "mystery": {
        "name": "Mystery",
        "baseline_rate": -0.05,
        "baseline_pitch": "+0Hz",
        "sentence_pause": 0.6,
        "reveal_pause": 1.0,
    },
    "hype": {
        "name": "Hype",
        "baseline_rate": 0.10,
        "baseline_pitch": "+2Hz",
        "sentence_pause": 0.3,
        "reveal_pause": 0.5,
    },
    "calm": {
        "name": "Calm",
        "baseline_rate": -0.10,
        "baseline_pitch": "-2Hz",
        "sentence_pause": 0.8,
        "reveal_pause": 0.8,
    },
}

def load_presets(config_path: Optional[Path] = None) -> Dict[str, dict]:
    """Load pacing presets from config.yaml or fallback to defaults.

    P0-1: when no path is given, read BASE_DIR/config.yaml (the repo's
    config.yaml) instead of silently returning the in-code defaults.
    """
    if config_path is None:
        config_path = BASE_DIR / "config.yaml"
    cfg = get_config(config_path=config_path)
    custom_presets = cfg.get("pacing_presets")
    if custom_presets and isinstance(custom_presets, dict):
        return custom_presets
    return DEFAULT_PRESETS

def format_rate(rate_val: float) -> str:
    pct = round(rate_val * 100)
    return f"+{pct}%" if pct >= 0 else f"{pct}%"

def parse_pitch_hz(pitch_str: str) -> int:
    match = re.match(r"([+-]?\d+)\s*Hz", pitch_str, re.IGNORECASE)
    return int(match.group(1)) if match else 0

def format_pitch(pitch_hz: int) -> str:
    return f"+{pitch_hz}Hz" if pitch_hz >= 0 else f"{pitch_hz}Hz"

def _clean_segment_text(raw_text: str) -> str:
    """Strip emphasis asterisks and normalize intra-tag text so TTS never speaks asterisks."""
    if not raw_text:
        return ""
    text = re.sub(r"\*+([^*\n]+)\*+", r"\1", raw_text)
    return text.replace("*", "").strip()

def parse_script(
    script: str,
    preset_name: str = "mystery",
    config_path: Optional[Path] = None,
    auto_sentence_pauses: bool = False
) -> List[Segment]:
    """
    Parse a script containing pacing markup into a list of SpeechSegment and PauseSegment items.
    By default (auto_sentence_pauses=False), text is kept coalesced at sentence/paragraph level
    and only splits where markup explicitly specifies a different rate/pitch or a pause (R2.6).
    """
    if not script or not script.strip():
        return []

    presets = load_presets(config_path)
    preset = presets.get(preset_name.lower(), DEFAULT_PRESETS["mystery"])

    baseline_rate = float(preset.get("baseline_rate", -0.05))
    baseline_pitch_hz = parse_pitch_hz(preset.get("baseline_pitch", "+0Hz"))
    sentence_pause = float(preset.get("sentence_pause", 0.6))

    token_pattern = re.compile(
        r"(\[pause\s+([0-9.]+)\])"
        r"|(\[slow\]([\s\S]*?)\[/slow\])"
        r"|(\[fast\]([\s\S]*?)\[/fast\])"
        r"|(\[whisper\]([\s\S]*?)\[/whisper\])"
        r"|(\[deep\]([\s\S]*?)\[/deep\])"
        r"|(\[shock\]([\s\S]*?)\[/shock\])"
        r"|(\[urgent\]([\s\S]*?)\[/urgent\])"
        r"|(\[solemn\]([\s\S]*?)\[/solemn\])"
        r"|(\[loud\]([\s\S]*?)\[/loud\])"
        r"|(\[suspense\]([\s\S]*?)\[/suspense\])"
        r"|(\*([^*\n]+)\*)",
        re.IGNORECASE
    )

    raw_segments: List[Segment] = []
    last_idx = 0

    for match in token_pattern.finditer(script):
        start, end = match.span()

        # Text before the matched tag
        if start > last_idx:
            pre_text = script[last_idx:start]
            _append_plain_text(raw_segments, pre_text, baseline_rate, baseline_pitch_hz, sentence_pause, auto_sentence_pauses)

        # 1. [pause X]
        if match.group(1):
            pause_sec = float(match.group(2))
            raw_segments.append(PauseSegment(duration=max(0.0, pause_sec)))

        # 2. [slow]...[/slow]
        elif match.group(3):
            inner_text = _clean_segment_text(match.group(4))
            if inner_text:
                effective_rate = baseline_rate - 0.15
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(baseline_pitch_hz),
                    volume="+0%"
                ))

        # 3. [fast]...[/fast]
        elif match.group(5):
            inner_text = _clean_segment_text(match.group(6))
            if inner_text:
                effective_rate = baseline_rate + 0.12
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(baseline_pitch_hz),
                    volume="+0%"
                ))

        # 4. [whisper]...[/whisper]
        elif match.group(7):
            inner_text = _clean_segment_text(match.group(8))
            if inner_text:
                effective_rate = baseline_rate - 0.10
                effective_pitch = baseline_pitch_hz - 4
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="-30%",
                    is_whisper=True
                ))

        # 5. [deep]...[/deep]
        elif match.group(9):
            inner_text = _clean_segment_text(match.group(10))
            if inner_text:
                effective_rate = baseline_rate - 0.08
                effective_pitch = baseline_pitch_hz - 6
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+10%"
                ))

        # 6. [shock]...[/shock]
        elif match.group(11):
            inner_text = _clean_segment_text(match.group(12))
            if inner_text:
                effective_rate = baseline_rate + 0.15
                effective_pitch = baseline_pitch_hz + 6
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+15%"
                ))

        # 7. [urgent]...[/urgent]
        elif match.group(13):
            inner_text = _clean_segment_text(match.group(14))
            if inner_text:
                effective_rate = baseline_rate + 0.22
                effective_pitch = baseline_pitch_hz + 1
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+10%"
                ))

        # 8. [solemn]...[/solemn]
        elif match.group(15):
            inner_text = _clean_segment_text(match.group(16))
            if inner_text:
                effective_rate = baseline_rate - 0.20
                effective_pitch = baseline_pitch_hz - 3
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+0%"
                ))

        # 9. [loud]...[/loud]
        elif match.group(17):
            inner_text = _clean_segment_text(match.group(18))
            if inner_text:
                effective_rate = baseline_rate
                effective_pitch = baseline_pitch_hz + 2
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+30%"
                ))

        # 10. [suspense]...[/suspense]  (slow + slightly lower pitch, like mystery)
        elif match.group(19):
            inner_text = _clean_segment_text(match.group(20))
            if inner_text:
                effective_rate = baseline_rate - 0.12
                effective_pitch = baseline_pitch_hz - 2
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+0%"
                ))

        # 11. *emphasis*
        elif match.group(21):
            inner_text = _clean_segment_text(match.group(22))
            if inner_text:
                if not raw_segments or not isinstance(raw_segments[-1], PauseSegment):
                    raw_segments.append(PauseSegment(duration=0.15))

                effective_rate = baseline_rate - 0.05
                effective_pitch = baseline_pitch_hz + 3
                raw_segments.append(SpeechSegment(
                    text=inner_text,
                    rate=format_rate(effective_rate),
                    pitch=format_pitch(effective_pitch),
                    volume="+15%",
                    is_emphasis=True
                ))

        last_idx = end

    # Text after the last tag
    if last_idx < len(script):
        tail_text = script[last_idx:]
        _append_plain_text(raw_segments, tail_text, baseline_rate, baseline_pitch_hz, sentence_pause, auto_sentence_pauses)

    return _clean_and_coalesce_segments(raw_segments)

def _append_plain_text(
    segments: List[Segment],
    text: str,
    rate: float,
    pitch_hz: int,
    sentence_pause: float,
    auto_sentence_pauses: bool
):
    clean_text = text.replace("*", "").strip()
    if not clean_text:
        return

    if not auto_sentence_pauses:
        segments.append(SpeechSegment(
            text=clean_text,
            rate=format_rate(rate),
            pitch=format_pitch(pitch_hz),
            volume="+0%"
        ))
        return

    sentences = re.split(r"([.?!]+(?:\s+|$))", clean_text)
    current_sentence = ""

    for part in sentences:
        if not part:
            continue
        current_sentence += part
        if re.search(r"[.?!]+(?:\s+|$)", part):
            sent_str = current_sentence.strip()
            if sent_str:
                segments.append(SpeechSegment(
                    text=sent_str,
                    rate=format_rate(rate),
                    pitch=format_pitch(pitch_hz),
                    volume="+0%"
                ))
                segments.append(PauseSegment(duration=sentence_pause))
            current_sentence = ""

    if current_sentence.strip():
        segments.append(SpeechSegment(
            text=current_sentence.strip(),
            rate=format_rate(rate),
            pitch=format_pitch(pitch_hz),
            volume="+0%"
        ))

def _clean_and_coalesce_segments(segments: List[Segment]) -> List[Segment]:
    result: List[Segment] = []

    for seg in segments:
        if isinstance(seg, PauseSegment):
            if seg.duration <= 0.01:
                continue
            if result and isinstance(result[-1], PauseSegment):
                result[-1].duration = max(result[-1].duration, seg.duration)
            else:
                result.append(seg)
        elif isinstance(seg, SpeechSegment):
            clean_text = seg.text.strip()
            if not clean_text:
                continue
            if not re.search(r"\w", clean_text):
                if result and isinstance(result[-1], SpeechSegment):
                    result[-1].text = (result[-1].text + clean_text).strip()
                continue

            if (
                result
                and isinstance(result[-1], SpeechSegment)
                and result[-1].rate == seg.rate
                and result[-1].pitch == seg.pitch
                and result[-1].volume == seg.volume
                and result[-1].is_whisper == seg.is_whisper
                and result[-1].is_emphasis == seg.is_emphasis
            ):
                result[-1].text = f"{result[-1].text} {clean_text}".strip()
            else:
                result.append(seg)

    if result and isinstance(result[-1], PauseSegment):
        result.pop()

    return result

def clean_speech_text(text: str) -> str:
    """
    R2.14: Sanitize text before sending to TTS synthesis.
    - Strips asterisks '*' used for emphasis so TTS never pronounces 'asterisk' or 'star'.
    - Converts em-dashes '—', en-dashes '–', and isolated dashes '--' into natural pauses (commas)
      so TTS never pronounces 'dash' or 'hyphen'.
    - Strips stray brackets and unclosed markup tags.
    - Preserves internal hyphens in compound words (e.g. 'twenty-five', 'well-known').
    - Normalizes spacing and redundant commas.
    """
    if not text:
        return ""

    # 1. Strip all asterisks (*word* -> word, stray * -> removed)
    cleaned = text.replace("*", "")

    # 2. Strip known markup tags and stray brackets
    cleaned = re.sub(r"\[/?(fast|slow|whisper|deep|shock|urgent|solemn|loud|suspense)\]", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\[pause\s+[0-9.]+\]", "", cleaned, flags=re.IGNORECASE)
    cleaned = cleaned.replace("[", "").replace("]", "")

    # 3. Convert em-dash (—), en-dash (–), and double/triple hyphens (--) to commas or natural pause punctuation
    cleaned = re.sub(r"[—–]", ", ", cleaned)
    cleaned = re.sub(r"--+", ", ", cleaned)
    cleaned = re.sub(r"\s+-\s+", ", ", cleaned)
    cleaned = re.sub(r"(\w)-\s+", r"\1, ", cleaned)
    cleaned = re.sub(r"\s+-(\w)", r", \1", cleaned)
    cleaned = re.sub(r"-+$", ",", cleaned.strip())
    cleaned = re.sub(r"^-+", "", cleaned.strip())

    # 4. Clean up any redundant commas, spaces, or space-before-comma
    cleaned = re.sub(r"\s+,", ",", cleaned)
    cleaned = re.sub(r",(\s*,)+", ",", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    # If cleaned is just a comma or punctuation without letters/digits, return empty
    if not re.search(r"\w", cleaned):
        return ""

    return cleaned


def calculate_preview_word_timings(
    script: str,
    total_duration: float,
    preset_name: str = "mystery"
) -> List[Dict[str, Union[str, float]]]:
    """
    R1.6: Calculate word-level start/end timestamps for real-time karaoke preview in the UI.
    Considers word length, punctuation pauses, explicit [pause X] tags, and rate adjustments.
    """
    if not script or not script.strip() or total_duration <= 0:
        return []

    segments = parse_script(script, preset_name=preset_name, auto_sentence_pauses=False)
    if not segments:
        words = re.findall(r"\S+", script)
        if not words:
            return []
        step = total_duration / len(words)
        return [{"word": w, "start": round(i * step, 3), "end": round((i + 1) * step, 3)} for i, w in enumerate(words)]

    total_explicit_pause = sum(s.duration for s in segments if isinstance(s, PauseSegment))
    if total_explicit_pause >= total_duration * 0.8:
        scale = (total_duration * 0.4) / max(0.1, total_explicit_pause)
        effective_pauses = [s.duration * scale if isinstance(s, PauseSegment) else 0.0 for s in segments]
        total_pause_used = sum(effective_pauses)
    else:
        effective_pauses = [s.duration if isinstance(s, PauseSegment) else 0.0 for s in segments]
        total_pause_used = total_explicit_pause

    speech_duration = max(0.1, total_duration - total_pause_used)

    word_entries = []
    for seg_idx, seg in enumerate(segments):
        if isinstance(seg, SpeechSegment):
            clean_seg = seg.text.replace("[", "").replace("]", "").replace("*", "")
            raw_words = [w for w in re.findall(r"\S+", clean_seg) if re.search(r"\w", w)]
            rate_factor = 1.0
            if "+" in seg.rate:
                try:
                    pct = float(seg.rate.replace("+", "").replace("%", "")) / 100.0
                    rate_factor = max(0.6, 1.0 - pct * 0.8)
                except (ValueError, TypeError):
                    # Safe fallback to default rate_factor=1.0 on malformed rate string.
                    pass
            elif "-" in seg.rate:
                try:
                    pct = float(seg.rate.replace("-", "").replace("%", "")) / 100.0
                    rate_factor = min(1.8, 1.0 + pct * 1.2)
                except (ValueError, TypeError):
                    # Safe fallback to default rate_factor=1.0 on malformed rate string.
                    pass

            for w in raw_words:
                clean_len = max(2, len(re.sub(r"[^\w]", "", w)))
                weight = clean_len * rate_factor
                if re.search(r"[,;—\-]$", w):
                    weight += 1.5
                elif re.search(r"[.!?…]$", w):
                    weight += 3.0
                word_entries.append((seg_idx, w, weight))

    if not word_entries:
        return []

    total_weight = sum(w[2] for w in word_entries)
    if total_weight <= 0:
        total_weight = 1.0

    result = []
    current_time = 0.0
    curr_word_idx = 0

    for seg_idx, seg in enumerate(segments):
        if isinstance(seg, PauseSegment):
            pause_len = effective_pauses[seg_idx]
            current_time += pause_len
        elif isinstance(seg, SpeechSegment):
            while curr_word_idx < len(word_entries) and word_entries[curr_word_idx][0] == seg_idx:
                _, word, weight = word_entries[curr_word_idx]
                w_duration = (weight / total_weight) * speech_duration
                w_start = round(current_time, 3)
                w_end = round(min(total_duration, current_time + w_duration), 3)
                if w_end <= w_start:
                    w_end = round(w_start + 0.05, 3)
                result.append({"word": word, "start": w_start, "end": w_end})
                current_time = w_end
                curr_word_idx += 1

    if result and result[-1]["end"] < total_duration:
        result[-1]["end"] = round(total_duration, 3)

    return result


class PacingService:
    """Service facade for script pacing operations."""
    @staticmethod
    def parse(script: str, preset_name: str = "mystery", config_path: Optional[Path] = None, auto_sentence_pauses: bool = False) -> List[Segment]:
        return parse_script(script, preset_name=preset_name, config_path=config_path, auto_sentence_pauses=auto_sentence_pauses)

    @staticmethod
    def calculate_word_timings(script: str, total_duration: float, preset_name: str = "mystery") -> List[Dict[str, Union[str, float]]]:
        return calculate_preview_word_timings(script, total_duration, preset_name=preset_name)
