"""
scripts_router.py - Presentation router for script evaluation endpoints.
Follows the 3-layer pattern: validates request, logs, delegates to ImpactService.
"""

import logging
from typing import List, Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from services.impact_service import ImpactService
from services.proofread_service import ProofreadService
from services.retention_service import RetentionService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/scripts", tags=["scripts"])


class ImpactRequest(BaseModel):
    text: str


class ProofreadRequest(BaseModel):
    text: str
    input_type: Literal["script", "srt"] = "script"


class RetentionGenerateRequest(BaseModel):
    topic: str = Field(min_length=1)
    facts: List[str] = Field(default_factory=list)
    duration_seconds: int = Field(default=60, ge=15, le=180)
    active_reference_ids: List[str] = Field(default_factory=list)
    language: Literal["en"] = "en"


@router.post("/impact")
async def api_evaluate_impact(payload: ImpactRequest):
    """R3.6: Evaluate script impact score (read-only, never edits script text)."""
    script_text = payload.text or ""
    if not script_text.strip():
        logger.warning("POST /api/scripts/impact rejected: empty text")
        raise HTTPException(
            status_code=400,
            detail="Kịch bản đang trống. Vui lòng nhập nội dung để đánh giá impact.",
        )

    logger.info("POST /api/scripts/impact received: chars=%d", len(script_text))
    result = await ImpactService.evaluate_impact(script_text)
    if result.get("error"):
        logger.warning("POST /api/scripts/impact returning error flag: %s", result.get("error_message"))
        return JSONResponse(status_code=502, content=result)
    return result


@router.post("/proofread")
async def api_proofread_script(payload: ProofreadRequest):
    """Proofread & Fact-check script or SRT (read-only, returns correction list)."""
    script_text = payload.text or ""
    if not script_text.strip():
        logger.warning("POST /api/scripts/proofread rejected: empty text")
        raise HTTPException(
            status_code=400,
            detail="Nội dung đang trống. Vui lòng nhập kịch bản hoặc phụ đề SRT để soát lỗi.",
        )

    logger.info(
        "POST /api/scripts/proofread received: input_type=%s, chars=%d",
        payload.input_type,
        len(script_text),
    )
    result = await ProofreadService.proofread(script_text, input_type=payload.input_type)
    if result.get("error"):
        logger.warning("POST /api/scripts/proofread returning error flag: %s", result.get("error_message"))
        return JSONResponse(status_code=502, content=result)
    return result


@router.post("/generate-retention")
async def api_generate_retention(payload: RetentionGenerateRequest):
    """Generate a retention-structured draft from user or researched facts and active Style Bank analysis."""
    logger.info(
        "POST /api/scripts/generate-retention received: duration=%s, facts=%d, references=%d",
        payload.duration_seconds,
        len(payload.facts),
        len(payload.active_reference_ids),
    )
    try:
        result = await RetentionService.generate(
            topic=payload.topic,
            facts=payload.facts,
            duration_seconds=payload.duration_seconds,
            active_reference_ids=payload.active_reference_ids,
            language=payload.language,
        )
        return result
    except ValueError as exc:
        logger.warning("POST /api/scripts/generate-retention rejected: %s", exc)
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        logger.error("POST /api/scripts/generate-retention failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=502, detail=str(exc))
