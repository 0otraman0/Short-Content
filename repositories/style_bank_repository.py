"""
style_bank_repository.py - Data access for Style Bank references.
"""

import json
import logging
import os
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_STYLE_BANK_PATH = BASE_DIR / "data" / "style_bank.json"
logger = logging.getLogger(__name__)
_save_lock = threading.Lock()

REQUIRED_FIELDS = (
    "id",
    "channel",
    "video_title",
    "url",
    "transcript",
    "analysis",
    "active",
)


def _validate_reference(reference: Dict[str, Any]) -> None:
    for field in REQUIRED_FIELDS:
        if field not in reference:
            raise ValueError(f"Style Bank reference missing required field: {field}")

    if not isinstance(reference["id"], str) or not reference["id"].strip():
        raise ValueError("Style Bank reference id must be a non-empty string.")
    if not isinstance(reference["active"], bool):
        raise ValueError("Style Bank reference active must be a boolean.")

    analysis = reference["analysis"]
    if not isinstance(analysis, dict):
        raise ValueError("Style Bank reference analysis must be an object.")
    for field in ("hook_type", "hook_text", "rehook_points", "open_loops", "pacing_notes", "ending_type"):
        if field not in analysis:
            raise ValueError(f"Style Bank analysis missing required field: {field}")
    if not isinstance(analysis["rehook_points"], list):
        raise ValueError("Style Bank analysis rehook_points must be a list.")
    for point in analysis["rehook_points"]:
        if not isinstance(point, dict):
            raise ValueError("Each Style Bank re-hook must be an object.")
        if not isinstance(point.get("text"), str) or not point["text"].strip():
            raise ValueError("Each Style Bank re-hook must contain exact quote text.")
        if not isinstance(point.get("position_pct"), (int, float)):
            raise ValueError("Each Style Bank re-hook must contain a numeric position_pct.")


class StyleBankRepository:
    """Persist and validate Style Bank references in data/style_bank.json."""

    def __init__(self, path: Optional[Path] = None):
        self.path = Path(path) if path else DEFAULT_STYLE_BANK_PATH

    def load(self) -> List[Dict[str, Any]]:
        if not self.path.exists():
            self.save([])
            return []
        try:
            references = json.loads(self.path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            logger.error("Failed to parse Style Bank %s", self.path, exc_info=True)
            raise ValueError("Style Bank không phải JSON hợp lệ.") from exc

        if not isinstance(references, list):
            raise ValueError("Style Bank phải là một danh sách JSON.")

        seen = set()
        for reference in references:
            if not isinstance(reference, dict):
                raise ValueError("Mỗi Style Bank reference phải là một object.")
            _validate_reference(reference)
            if reference["id"] in seen:
                raise ValueError(f"Trùng Style Bank id: {reference['id']}")
            seen.add(reference["id"])
        return references

    def save(self, references: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        for reference in references:
            _validate_reference(reference)

        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(references, ensure_ascii=False, indent=2) + "\n"
        with _save_lock:
            tmp_path = self.path.with_suffix(".tmp")
            tmp_path.write_text(payload, encoding="utf-8")
            os.replace(tmp_path, self.path)
        return references

    def list(self, active_only: bool = False) -> List[Dict[str, Any]]:
        references = self.load()
        if active_only:
            return [reference for reference in references if reference["active"]]
        return references

    def get(self, reference_id: str) -> Optional[Dict[str, Any]]:
        for reference in self.load():
            if reference["id"] == reference_id:
                return reference
        return None

    def add(self, reference: Dict[str, Any]) -> Dict[str, Any]:
        references = self.load()
        reference["id"] = reference.get("id") or f"style_{uuid.uuid4().hex[:12]}"
        _validate_reference(reference)
        if any(item["id"] == reference["id"] for item in references):
            raise ValueError(f"Trùng Style Bank id: {reference['id']}")
        references.append(reference)
        self.save(references)
        return reference

    def delete(self, reference_id: str) -> bool:
        references = self.load()
        kept = [reference for reference in references if reference["id"] != reference_id]
        if len(kept) == len(references):
            return False
        self.save(kept)
        return True

    def set_active(self, reference_id: str, active: bool) -> Optional[Dict[str, Any]]:
        references = self.load()
        for reference in references:
            if reference["id"] == reference_id:
                reference["active"] = bool(active)
                self.save(references)
                return reference
        return None
