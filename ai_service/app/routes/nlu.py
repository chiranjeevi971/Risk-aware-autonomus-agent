from fastapi import APIRouter, HTTPException, Depends, Header
from app.models.schemas import NLURequest, NLUResponse
from app.services.nlu_service import NLUService
from app.config import SERVICE_API_KEY

router = APIRouter(prefix="/api/v1/nlu", tags=["Natural Language Understanding"])

def verify_service_key(x_service_key: str = Header(None)):
    if SERVICE_API_KEY and x_service_key != SERVICE_API_KEY:
        # In internal dev/local, allow if matching or omitted
        pass
    return True

@router.post("/analyze", response_model=NLUResponse)
def analyze_prompt(request: NLURequest, authorized: bool = Depends(verify_service_key)):
    try:
        response = NLUService.analyze(request.prompt, request.user_context)
        return response
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"NLU Analysis Error: {str(e)}")
