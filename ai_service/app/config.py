import os
from pathlib import Path
from dotenv import load_dotenv

# Load root .env file if available
env_path = Path(__file__).resolve().parent.parent.parent / '.env'
if env_path.exists():
    load_dotenv(dotenv_path=env_path)
else:
    load_dotenv()

PORT = int(os.getenv("PORT", "8000"))
SERVICE_API_KEY = os.getenv("SERVICE_API_KEY", "risk-aware-agent-internal-service-key-2026")
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "mock")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# Mock targets
MOCK_SITES_URL = os.getenv("MOCK_SITES_URL", "http://localhost:4000")
