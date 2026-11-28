"""
topic_service.py - Business Logic for the Topic Suggestion bank.

No internet, no API key, no AI call: topics live in data/topics.json
(hook + fact + source, already fact-checked). The service only
lists them, picks an unused one at random, and remembers which
ones have been used, so the same topic is never suggested twice.

Follows the repo's 3-layer style: plain functions + a small
stateless TopicService facade, stdlib only.
"""

import json
import random
import re
from pathlib import Path
from typing import Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_TOPICS_PATH = BASE_DIR / "data" / "topics.json"

REQUIRED_FIELDS = ("id", "hook", "fact", "source", "status")
_RECENT_AI_HOOKS = set()

FACT_DOMAINS = [
    "deep sea mysteries, abyssal creatures, and ocean trench adaptations",
    "astronomy, exoplanets, strange asteroids, and stellar phenomena",
    "ancient archaeology, forgotten civilizations, and lost engineering",
    "quantum mechanics, exotic physics, and bizarre materials",
    "neuroscience, memory illusions, and human physiological oddities",
    "paleontology, prehistoric monsters, and evolution anomalies",
    "bizarre botany, carnivorous flora, and subterranean fungal networks",
    "animal superpowers, extreme venom, and collective insect intelligence",
    "geology, subterranean crystals, extreme volcanism, and rare minerals",
    "historical coincidences, bizarre expeditions, and historical oddities",
    "atmospheric physics, upper-atmosphere lightning, and extreme meteorology",
    "microbiology, extremophile organisms, and cellular biology wonders",
]

MYSTERY_DOMAINS = [
    "unsolved astrophysical signals, fast radio bursts, and cosmic anomalies",
    "deep ocean unidentified sounds, abyssal trenches, and unexplored marine phenomena",
    "unresolved quantum mechanics paradoxes, measurement problems, and dark matter mysteries",
    "archaeological enigmas, lost ancient scripts, and undeciphered engineering feats",
    "geological mysteries, ball lightning, singing sand dunes, and earth acoustic phenomena",
    "evolutionary puzzles, missing fossil links, and unexplainable animal behaviors",
    "neuroscience enigmas, savant syndrome, and unexplained perceptual phenomena",
    "ancient climatic anomalies, mysterious historical events, and atmospheric optical mysteries",
]


def load_topics(path: Optional[Path] = None) -> List[Dict]:
    """Load and validate the topic bank. Raises FileNotFoundError / ValueError."""
    topics_path = Path(path) if path else DEFAULT_TOPICS_PATH
    if not topics_path.exists():
        raise FileNotFoundError(
            f"Không tìm thấy ngân hàng chủ đề: {topics_path}. "
            "Hãy copy data/topics.json vào thư mục data/ của repo."
        )
    with open(topics_path, encoding="utf-8") as f:
        topics = json.load(f)
    if not isinstance(topics, list) or not topics:
        raise ValueError("Ngân hàng chủ đề trống hoặc sai định dạng (cần 1 list JSON).")
    seen = set()
    for t in topics:
        for field in REQUIRED_FIELDS:
            if field not in t or t[field] in (None, ""):
                raise ValueError(f"Chủ đề thiếu trường bắt buộc: {field} (id={t.get('id')})")
        if t["status"] not in ("unused", "used"):
            raise ValueError(f"Chủ đề {t['id']} có status sai: {t['status']} (chỉ unused/used)")
        if t["id"] in seen:
            raise ValueError(f"Trùng id chủ đề: {t['id']}")
        seen.add(t["id"])
    return topics


def _save_topics(topics: List[Dict], path: Optional[Path] = None) -> None:
    topics_path = Path(path) if path else DEFAULT_TOPICS_PATH
    topics_path.parent.mkdir(parents=True, exist_ok=True)
    with open(topics_path, "w", encoding="utf-8") as f:
        json.dump(topics, f, ensure_ascii=False, indent=2)
        f.write("\n")


def list_topics(only_unused: bool = False, path: Optional[Path] = None) -> List[Dict]:
    """Return all topics, or only unused ones when only_unused=True."""
    topics = load_topics(path)
    if only_unused:
        return [t for t in topics if t["status"] == "unused"]
    return topics


def get_topic(topic_id: str, path: Optional[Path] = None) -> Dict:
    """Return one topic by id. Raises KeyError when the id does not exist."""
    for t in load_topics(path):
        if str(t["id"]) == str(topic_id):
            return t
    raise KeyError(f"Không có chủ đề id={topic_id}")


def suggest_topic(path: Optional[Path] = None, seed: Optional[int] = None) -> Optional[Dict]:
    """Pick one random unused topic, or None when every topic is used."""
    unused = list_topics(only_unused=True, path=path)
    if not unused:
        return None
    rng = random.Random(seed) if seed is not None else random
    return rng.choice(unused)


def suggest_topics(count: int = 3, path: Optional[Path] = None) -> List[Dict]:
    """Pick up to `count` random unused topics (fewer when the bank runs low)."""
    unused = list_topics(only_unused=True, path=path)
    if not unused:
        return []
    return random.sample(unused, min(count, len(unused)))


def parse_generated_topics(text: str) -> List[Dict]:
    """Parse Gemini's JSON reply (an array or list of topic objects) into topic dicts."""
    if not text or not str(text).strip():
        raise ValueError("AI không trả về nội dung.")
    raw_text = str(text).strip()
    items = []

    # 1. Try finding a JSON array [...]
    match_arr = re.search(r"\[[\s\S]*\]", raw_text)
    if match_arr:
        try:
            parsed = json.loads(match_arr.group(0))
            if isinstance(parsed, list):
                items = parsed
        except json.JSONDecodeError:
            pass

    # 2. If array matching didn't yield items, match individual JSON objects {...}
    if not items:
        for m in re.finditer(r"\{[^{}]*\}", raw_text):
            try:
                obj = json.loads(m.group(0))
                if isinstance(obj, dict) and obj.get("hook"):
                    items.append(obj)
            except json.JSONDecodeError:
                continue

    # 3. Fallback to single object { ... } if regex was multi-line
    if not items:
        single_match = re.search(r"\{[\s\S]*\}", raw_text)
        if single_match:
            try:
                obj = json.loads(single_match.group(0))
                if isinstance(obj, dict):
                    items = [obj]
            except json.JSONDecodeError:
                pass

    if not items:
        raise ValueError("AI không trả về định dạng JSON hợp lệ.")

    results = []
    for data in items:
        if not isinstance(data, dict):
            continue
        hook = str(data.get("hook") or "").strip()
        fact = str(data.get("fact") or "").strip()
        source = str(data.get("source") or "").strip()
        topic_type = str(data.get("topic_type") or data.get("type") or "").strip().lower()
        category = str(data.get("category") or "").strip().lower()
        if hook and fact:
            topic_item = {
                "hook": hook,
                "fact": fact,
                "source": source or "AI gợi ý — chưa kiểm chứng nguồn.",
                "ai_generated": True,
            }
            if topic_type:
                topic_item["topic_type"] = topic_type
            if category:
                topic_item["category"] = category
            results.append(topic_item)

    if not results:
        raise ValueError("AI trả về danh sách chủ đề nhưng thiếu hook hoặc fact.")
    return results


def parse_generated_topic(text: str) -> Dict:
    """Parse Gemini's JSON reply into a single topic dict. Raises ValueError on bad output."""
    topics = parse_generated_topics(text)
    return topics[0]


async def generate_topics(
    count: int = 10,
    path: Optional[Path] = None,
    exclude_hooks: Optional[List[str]] = None,
    attempts: int = 3,
    _generate_text=None,
    topic_type: str = "fact",
) -> List[Dict]:
    """Ask Gemini for `count` NEW topics (mode: 'fact' or 'hypothesis') not already in the bank.

    Returns a list of {hook, fact, source, ai_generated: True, topic_type}. The topics are NOT
    automatically saved to the bank — caller decides whether to save them.
    Raises RuntimeError when Gemini fails or only suggests duplicates after `attempts` tries.
    """
    global _RECENT_AI_HOOKS
    if _generate_text is None:
        from services.gemini_service import generate_text as _generate_text

    existing = {t["hook"].strip().lower() for t in load_topics(path)}
    existing.update(_RECENT_AI_HOOKS)
    if exclude_hooks:
        for h in exclude_hooks:
            if h and str(h).strip():
                existing.add(str(h).strip().lower())

    seed = random.randint(1000, 999999)
    avoid_list = sorted(existing)
    avoid = "; ".join(avoid_list[-40:] if len(avoid_list) > 40 else avoid_list) if avoid_list else "none"

    if topic_type == "hypothesis":
        chosen_domains = random.sample(MYSTERY_DOMAINS, k=min(4, len(MYSTERY_DOMAINS)))
        domains_str = ", ".join(chosen_domains)
        prompt = (
            "You are a topic researcher for a YouTube Shorts channel that explores "
            "scientifically verified mysteries and well-documented unsolved hypotheses.\n"
            f"Suggest {count} SURPRISING, documented unsolved scientific questions or mysteries suitable for 60-second Shorts.\n"
            f"Focus on diverse angles from these fields: {domains_str}.\n"
            "CRITICAL RULES:\n"
            "- Each topic must be a REAL, scientifically documented phenomenon with verified observations (e.g. Wow! signal, Oumuamua trajectory, Ball lightning, Mpemba effect, Tabby's Star dimming).\n"
            "- AVOID pseudoscience, conspiracy theories, urban legends, cryptids, or debunked myths.\n"
            f"- They must NOT duplicate any of these already-covered hooks: {avoid}.\n"
            f"- Randomization seed: {seed}.\n"
            "Reply with a JSON ARRAY ONLY (no other text, no markdown outside JSON):\n"
            "[\n"
            '  {"hook": "One curious, suspenseful opening question or sentence, under 15 words.", '
            '"fact": "One or two sentences explaining the verified observation and the leading scientific hypothesis.", '
            '"source": "Authoritative scientific institution or journal, e.g. NASA, Science, Nature, NOAA.", '
            '"topic_type": "hypothesis", '
            '"category": "space | ocean | physics | history | geology | body | nature"}\n'
            "]\n"
            "Write in English. Never fabricate observations."
        )
        sys_inst = "Reply with a JSON array only. Each item must represent a real scientific mystery or hypothesis."
    else:
        chosen_domains = random.sample(FACT_DOMAINS, k=min(4, len(FACT_DOMAINS)))
        domains_str = ", ".join(chosen_domains)
        prompt = (
            "You are a fact-checker for a YouTube Shorts channel about mind-blowing, verified facts.\n"
            f"Suggest {count} FRESH, distinct, surprising, verified facts suitable for 60-second Shorts.\n"
            f"Focus on diverse angles from these fields: {domains_str}.\n"
            "AVOID overused trivia clichés (e.g. bananas radioactivity, Cleopatra closer to iPhone, honey never spoils, sharks older than trees).\n"
            f"They must NOT duplicate any of these already-covered hooks: {avoid}.\n"
            f"Randomization seed: {seed}.\n"
            "Reply with a JSON ARRAY ONLY (no other text, no markdown outside JSON):\n"
            "[\n"
            '  {"hook": "One short surprising sentence, under 15 words.", '
            '"fact": "One or two sentences explaining the fact with the key number or date.", '
            '"source": "Name of a trustworthy source, e.g. NASA, Nature, Science, Britannica, Smithsonian.", '
            '"topic_type": "fact"}\n'
            "]\n"
            "Rules: only facts you are confident about; each of the 10 topics must cover a different subject. "
            "Write in English. Never invent numbers, dates, or names."
        )
        sys_inst = "Reply with a JSON array only. Never invent statistics, dates, names, or sources."

    last_error = None
    for _ in range(attempts):
        try:
            raw = await _generate_text(prompt, system_instruction=sys_inst)
            parsed = parse_generated_topics(raw)
        except Exception as e:
            last_error = e
            continue

        unique_batch = []
        seen_in_batch = set()
        for t in parsed:
            hook_lower = t["hook"].strip().lower()
            if hook_lower not in existing and hook_lower not in seen_in_batch:
                seen_in_batch.add(hook_lower)
                # Ensure topic_type is set
                if "topic_type" not in t:
                    t["topic_type"] = topic_type
                unique_batch.append(t)

        if unique_batch:
            chosen = unique_batch[:count]
            for t in chosen:
                _RECENT_AI_HOOKS.add(t["hook"].strip().lower())
            if len(_RECENT_AI_HOOKS) > 200:
                # Keep size bounded
                excess = len(_RECENT_AI_HOOKS) - 100
                for _ in range(excess):
                    _RECENT_AI_HOOKS.pop()
            return chosen

        last_error = ValueError("Gemini chỉ gợi ý các chủ đề đã có trong ngân hàng.")

    raise RuntimeError(f"Không tạo được danh sách chủ đề mới: {last_error}")


async def generate_topic(path: Optional[Path] = None, attempts: int = 3, _generate_text=None) -> Dict:
    """Ask Gemini for one NEW topic not already in the bank."""
    topics = await generate_topics(count=1, path=path, attempts=attempts, _generate_text=_generate_text)
    return topics[0]


def create_topic(hook: str, fact: str, source: str = "", path: Optional[Path] = None) -> Dict:
    """Append a new topic to the bank with the next id. Persists to data/topics.json."""
    hook = (hook or "").strip()
    fact = (fact or "").strip()
    source = (source or "").strip() or "Tự thêm — chưa kiểm chứng nguồn."
    if not hook or not fact:
        raise ValueError("Chủ đề mới cần có hook và fact.")
    topics = load_topics(path)
    next_id = max((int(t["id"]) for t in topics), default=0) + 1
    topic = {"id": f"{next_id:02d}", "hook": hook, "fact": fact, "source": source, "status": "unused"}
    topics.append(topic)
    _save_topics(topics, path)
    return topic


def mark_used(topic_id: str, used: bool = True, path: Optional[Path] = None) -> Dict:
    """Mark a topic used (or unused again). Persists to data/topics.json."""
    topics = load_topics(path)
    for t in topics:
        if str(t["id"]) == str(topic_id):
            t["status"] = "used" if used else "unused"
            _save_topics(topics, path)
            return t
    raise KeyError(f"Không có chủ đề id={topic_id}")


def counts(path: Optional[Path] = None) -> Dict[str, int]:
    """Return {"total": N, "unused": n, "used": m} for the UI header."""
    topics = load_topics(path)
    unused = sum(1 for t in topics if t["status"] == "unused")
    return {"total": len(topics), "unused": unused, "used": len(topics) - unused}


class TopicService:
    """Stateless service facade, same shape as GeminiService in this repo."""

    @staticmethod
    def list_topics(only_unused: bool = False) -> List[Dict]:
        return list_topics(only_unused=only_unused)

    @staticmethod
    def get_topic(topic_id: str) -> Dict:
        return get_topic(topic_id)

    @staticmethod
    def suggest_topic() -> Optional[Dict]:
        return suggest_topic()

    @staticmethod
    def suggest_topics(count: int = 3) -> List[Dict]:
        return suggest_topics(count)

    @staticmethod
    def create_topic(hook: str, fact: str, source: str = "") -> Dict:
        return create_topic(hook, fact, source)

    @staticmethod
    async def generate_topic() -> Dict:
        return await generate_topic()

    @staticmethod
    async def generate_topics(count: int = 10, exclude_hooks: Optional[List[str]] = None, topic_type: str = "fact") -> List[Dict]:
        return await generate_topics(count=count, exclude_hooks=exclude_hooks, topic_type=topic_type)

    @staticmethod
    def mark_used(topic_id: str, used: bool = True) -> Dict:
        return mark_used(topic_id, used=used)

    @staticmethod
    def counts() -> Dict[str, int]:
        return counts()
