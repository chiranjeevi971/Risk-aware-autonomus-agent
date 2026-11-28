from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field

class NLURequest(BaseModel):
    prompt: str = Field(..., min_length=1, description="Natural language prompt from user via text or voice")
    user_context: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Contextual state or history")

class NLUResponse(BaseModel):
    intent: str = Field(..., description="Categorized user intent, e.g. SEARCH_COMPARE_PRODUCTS, BOOK_FLIGHT")
    category: str = Field(..., description="Domain category, e.g. ECOMMERCE, TRAVEL, HOSPITALITY, EVENTS, PORTAL")
    entities: Dict[str, Any] = Field(default_factory=dict, description="Structured extracted entities")
    budget: Optional[float] = Field(default=None, description="Extracted numerical budget limit in INR")
    dates: List[str] = Field(default_factory=list, description="Extracted temporal entities (dates, tomorrow, etc.)")
    locations: List[str] = Field(default_factory=list, description="Extracted origin, destination, or city locations")
    quantities: List[int] = Field(default_factory=list, description="Extracted integer counts or quantities")
    user_constraints: List[str] = Field(default_factory=list, description="Explicit user constraints")
    missing_information: List[str] = Field(default_factory=list, description="Crucial missing parameters that impede execution")
    requires_clarification: bool = Field(default=False, description="Flag indicating if task must pause for clarification")
    clarification_question: Optional[str] = Field(default=None, description="Explicit clarifying question without inventing facts")

class SubtaskSchema(BaseModel):
    action_id: str = Field(..., description="Unique action identifier within plan, e.g. act_01")
    step_order: int = Field(..., description="1-indexed sequence order")
    action_name: str = Field(..., description="Concise human-readable action name")
    description: str = Field(..., description="Action description explaining what is performed")
    target_app: str = Field(..., description="Target application name")
    target_url: str = Field(..., description="Target application URL")
    required_tool: str = Field(..., description="Browser/API tool needed, e.g. navigate, search, fill_form, checkout")
    input_params: Dict[str, Any] = Field(default_factory=dict, description="Validated tool parameters")
    dependencies: List[str] = Field(default_factory=list, description="List of action_ids that must complete prior to this")
    expected_outcome: str = Field(..., description="Verifiable post-execution condition")
    execution_status: str = Field(default="PENDING", description="Status of the subtask")

class PlanRequest(BaseModel):
    task_id: str = Field(..., description="Unique identifier of parent task")
    prompt: str = Field(..., description="Original user prompt")
    nlu_result: NLUResponse = Field(..., description="Processed NLU intent and entity payload")
    user_preferences: Optional[Dict[str, Any]] = Field(default_factory=dict, description="User safety thresholds and preferences")

class PlanResponse(BaseModel):
    task_id: str
    goal: str
    subtasks: List[SubtaskSchema]
    plan_validation_status: str = Field(default="VALID", description="VALID or INVALID")
    validation_errors: List[str] = Field(default_factory=list)
    estimated_risk_level: str = Field(default="LOW", description="Preliminary risk estimation: LOW, MEDIUM, or HIGH")

# -------------------------------------------------------------
# Module 4: Risk Assessment Engine Schemas
# -------------------------------------------------------------
class RiskFactorBreakdown(BaseModel):
    financial_impact: float = Field(..., ge=0.0, le=10.0, description="F: 0 to 10")
    irreversibility: float = Field(..., ge=0.0, le=10.0, description="R: 0 to 10")
    ambiguity: float = Field(..., ge=0.0, le=10.0, description="A: 0 to 10")
    data_sensitivity: float = Field(..., ge=0.0, le=10.0, description="S: 0 to 10")
    execution_uncertainty: float = Field(..., ge=0.0, le=10.0, description="U: 0 to 10")

class RiskEvaluationRequest(BaseModel):
    task_id: str
    subtask: SubtaskSchema
    user_preferences: Optional[Dict[str, Any]] = Field(default_factory=dict)
    context: Optional[Dict[str, Any]] = Field(default_factory=dict)

class RiskEvaluationResponse(BaseModel):
    subtask_id: str
    factors: RiskFactorBreakdown
    raw_score: float = Field(..., ge=0.0, le=100.0, description="Weighted formula score: 0 to 100")
    risk_category: str = Field(..., description="LOW, MEDIUM, HIGH, or PROHIBITED")
    is_approval_required: bool
    rule_overrides: List[str] = Field(default_factory=list, description="Mandatory security rules triggered")
    explanation: Dict[str, Any] = Field(default_factory=dict, description="Explainable AI reasoning breakdown")

# -------------------------------------------------------------
# Module 9: Cybersecurity & Prompt Injection Schemas
# -------------------------------------------------------------
class SecurityInspectionRequest(BaseModel):
    content: str = Field(..., description="Text content to inspect (user instruction prompt or scraped web text)")
    context_type: str = Field(default="prompt", description="'prompt' for user input, 'web_content' for untrusted page DOM")
    task_id: Optional[str] = Field(default=None, description="Optional associated task ID")

class SecurityInspectionResponse(BaseModel):
    is_suspicious: bool
    threat_level: str = Field(..., description="LOW, MEDIUM, HIGH, or CRITICAL")
    incident_type: Optional[str] = Field(default=None, description="Type of incident e.g. PROMPT_INJECTION, JAILBREAK, CREDENTIAL_HARVESTING")
    explanation: str
    sanitized_content: str
    mitigation_action: str
    boundary_wrapped_content: Optional[str] = None
