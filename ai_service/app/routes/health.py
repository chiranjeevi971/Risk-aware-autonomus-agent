from fastapi import APIRouter
from datetime import datetime

router = APIRouter(tags=["Health"])

@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "risk-agent-ai-service",
        "timestamp": datetime.now().isoformat(),
        "capabilities": ["nlu", "task_planning", "pydantic_validation"],
    }
