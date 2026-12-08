"""
scripts_router.py - Presentation router for script evaluation endpoints.
Follows the 3-layer pattern: validates request, logs, delegates to ImpactService.
"""

import logging
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from services.impact_service import ImpactService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/scripts", tags=["scripts"])


class ImpactRequest(BaseModel):
    text: str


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
