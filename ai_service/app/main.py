from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import nlu, planner, health, risk_engine, security
from app.config import PORT

app = FastAPI(
    title="Risk-Aware Autonomous AI Web Agent - AI Service",
    description="Natural Language Understanding, Task Planning, and Hybrid Risk Assessment Engine",
    version="1.0.0",
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Routes
app.include_router(health.router)
app.include_router(nlu.router)
app.include_router(planner.router)
app.include_router(risk_engine.router)
app.include_router(security.router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=PORT, reload=True)
