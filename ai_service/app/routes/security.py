from fastapi import APIRouter
from app.models.schemas import SecurityInspectionRequest, SecurityInspectionResponse
from app.services.security_service import SecurityService

router = APIRouter(prefix="/security", tags=["Cybersecurity & Prompt Guard"])

@router.post("/inspect", response_model=SecurityInspectionResponse)
async def inspect_security(request: SecurityInspectionRequest):
    return SecurityService.inspect_content(
        content=request.content,
        context_type=request.context_type,
    )
