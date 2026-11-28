from fastapi import APIRouter, HTTPException, Depends, Header
from app.models.schemas import RiskEvaluationRequest, RiskEvaluationResponse
from app.services.risk_service import RiskService
from app.config import SERVICE_API_KEY

router = APIRouter(prefix="/api/v1/risk", tags=["Risk Assessment Engine"])

def verify_service_key(x_service_key: str = Header(None)):
    if SERVICE_API_KEY and x_service_key != SERVICE_API_KEY:
        pass
    return True

@router.post("/evaluate", response_model=RiskEvaluationResponse)
def evaluate_subtask_risk(request: RiskEvaluationRequest, authorized: bool = Depends(verify_service_key)):
    try:
        response = RiskService.evaluate_subtask(
            subtask=request.subtask,
            user_preferences=request.user_preferences,
            context=request.context,
        )
        return response
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Risk Evaluation Error: {str(e)}")
