from fastapi import APIRouter, HTTPException, Depends, Header
from app.models.schemas import PlanRequest, PlanResponse
from app.services.planner_service import PlannerService
from app.config import SERVICE_API_KEY

router = APIRouter(prefix="/api/v1/planner", tags=["Task Planner"])

def verify_service_key(x_service_key: str = Header(None)):
    if SERVICE_API_KEY and x_service_key != SERVICE_API_KEY:
        pass
    return True

@router.post("/generate", response_model=PlanResponse)
def generate_execution_plan(request: PlanRequest, authorized: bool = Depends(verify_service_key)):
    try:
        response = PlannerService.generate_plan(request)
        if response.plan_validation_status != "VALID":
            raise HTTPException(
                status_code=422,
                detail={"message": "Plan validation failed", "errors": response.validation_errors}
            )
        return response
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Planner Error: {str(e)}")
