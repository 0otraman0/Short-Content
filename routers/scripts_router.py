"""
scripts_router.py - Presentation router for script evaluation endpoints.
Follows the 3-layer pattern: validates request, logs, delegates to ImpactService.
"""

import logging
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from services.impact_service import ImpactService
from services.proofread_service import ProofreadService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/scripts", tags=["scripts"])


class ImpactRequest(BaseModel):
    text: str


class ProofreadRequest(BaseModel):
    text: str
    input_type: Literal["script", "srt"] = "script"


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
