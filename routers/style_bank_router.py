"""
style_bank_router.py - Presentation routes for Style Bank references.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from services.style_bank_service import StyleBankService

router = APIRouter(prefix="/api/style-bank", tags=["style-bank"])


class StyleBankCreateRequest(BaseModel):
    channel: str = Field(min_length=1)
    video_title: str = Field(min_length=1)
    url: str = ""
    transcript: str = Field(min_length=1)


class StyleBankActiveRequest(BaseModel):
    active: bool


@router.get("")
async def api_list_style_bank(active_only: bool = False):
    try:
        references = StyleBankService.list_references(active_only=active_only)
        return {"success": True, "references": references}
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("")
async def api_add_style_bank_reference(payload: StyleBankCreateRequest):
    try:
        reference = await StyleBankService.add_reference(
            channel=payload.channel,
            video_title=payload.video_title,
            url=payload.url,
            transcript=payload.transcript,
        )
        return {"success": True, "reference": reference}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi phân tích Style Bank: {str(exc)}")


@router.delete("/{reference_id}")
async def api_delete_style_bank_reference(reference_id: str):
    if not StyleBankService.delete_reference(reference_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy Style Bank reference.")
    return {"success": True}


@router.patch("/{reference_id}/active")
async def api_set_style_bank_active(reference_id: str, payload: StyleBankActiveRequest):
    reference = StyleBankService.set_active(reference_id, payload.active)
    if reference is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy Style Bank reference.")
    return {"success": True, "reference": reference}
