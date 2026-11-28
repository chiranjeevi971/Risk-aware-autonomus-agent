import re
from typing import Dict, Any, List, Tuple
from app.models.schemas import SubtaskSchema, RiskFactorBreakdown, RiskEvaluationResponse

class RiskService:
    # Default academic experimental parameters
    DEFAULT_WEIGHTS = {
        'financial': 0.30,
        'reversibility': 0.25,
        'ambiguity': 0.15,
        'data_sensitivity': 0.20,
        'uncertainty': 0.10,
    }
    DEFAULT_THRESHOLDS = {
        'low': 30,
        'high': 60,
    }

    @classmethod
    def evaluate_subtask(
        cls,
        subtask: SubtaskSchema,
        user_preferences: Dict[str, Any] = None,
        context: Dict[str, Any] = None
    ) -> RiskEvaluationResponse:
        user_preferences = user_preferences or {}
        context = context or {}

        # 1. Retrieve configured weights and thresholds
        weights = user_preferences.get('weights') or cls.DEFAULT_WEIGHTS
        w_f = float(weights.get('financial', 0.30))
        w_r = float(weights.get('reversibility', 0.25))
        w_a = float(weights.get('ambiguity', 0.15))
        w_s = float(weights.get('data_sensitivity', 0.20))
        w_u = float(weights.get('uncertainty', 0.10))

        threshold_low = int(user_preferences.get('risk_threshold_low', cls.DEFAULT_THRESHOLDS['low']))
        threshold_high = int(user_preferences.get('risk_threshold_high', cls.DEFAULT_THRESHOLDS['high']))

        tool = subtask.required_tool
        params = subtask.input_params or {}
        url = subtask.target_url or ""
        desc = (subtask.description or "").lower()

        # ---------------------------------------------------------
        # Step 1: Compute the 5 Risk Factor Dimensions (0.0 to 10.0)
        # ---------------------------------------------------------
        # Factor 1: Financial Impact (F)
        f_score = 0.0
        if tool == 'checkout':
            amount = float(params.get('amount', 15000))
            f_score = min(10.0, max(7.0, amount / 2000.0))
        elif tool == 'add_to_cart':
            f_score = 2.5
        elif tool in ('search', 'compare', 'navigate', 'fill_form'):
            f_score = 0.0

        # Factor 2: Irreversibility (R)
        r_score = 0.0
        if tool in ('checkout', 'submit_form', 'register_event'):
            r_score = 9.5
        elif tool == 'add_to_cart':
            r_score = 2.0  # Cart can be emptied
        elif tool == 'fill_form':
            r_score = 2.5  # Form can be cleared before submit
        elif tool in ('search', 'compare', 'navigate', 'extract_data'):
            r_score = 0.0

        # Factor 3: Ambiguity (A)
        a_score = 1.0
        if not params:
            a_score = 5.0
        if 'amount' in params and params['amount'] is None:
            a_score += 3.0

        # Factor 4: Data Sensitivity (S)
        s_score = 0.5
        if tool == 'submit_form':
            s_score = 8.5  # Transmits full name, email, purpose externally
        elif tool == 'fill_form':
            s_score = 2.0  # Populates local form inputs in DOM without transmitting
        elif tool == 'register_event':
            s_score = 7.0  # Transmits attendee credentials
        elif tool == 'checkout':
            s_score = 8.0  # Transmits financial tokens / cart identifiers
        elif tool in ('search', 'compare', 'navigate'):
            s_score = 0.0  # Public catalog browsing

        # Factor 5: Execution Uncertainty (U)
        u_score = 2.0
        if 'timeout' in context or 'fault' in context:
            u_score = 7.0
        elif tool in ('checkout', 'submit_form'):
            u_score = 4.0

        # Clamp all factors to [0.0, 10.0]
        factors = RiskFactorBreakdown(
            financial_impact=round(min(10.0, max(0.0, f_score)), 2),
            irreversibility=round(min(10.0, max(0.0, r_score)), 2),
            ambiguity=round(min(10.0, max(0.0, a_score)), 2),
            data_sensitivity=round(min(10.0, max(0.0, s_score)), 2),
            execution_uncertainty=round(min(10.0, max(0.0, u_score)), 2),
        )

        # ---------------------------------------------------------
        # Step 2: Compute Weighted Mathematical Risk Score
        # Formula: 10 * (w_F*F + w_R*R + w_A*A + w_S*S + w_U*U)
        # ---------------------------------------------------------
        raw_score = 10.0 * (
            w_f * factors.financial_impact +
            w_r * factors.irreversibility +
            w_a * factors.ambiguity +
            w_s * factors.data_sensitivity +
            w_u * factors.execution_uncertainty
        )
        raw_score = round(min(100.0, max(0.0, raw_score)), 2)

        # ---------------------------------------------------------
        # Step 3: Determine Initial Category by Numerical Thresholds
        # ---------------------------------------------------------
        if raw_score < threshold_low:
            category = "LOW"
            approval_required = False
        elif raw_score < threshold_high:
            category = "MEDIUM"
            approval_required = True
        else:
            category = "HIGH"
            approval_required = True

        # ---------------------------------------------------------
        # Step 4: Mandatory Deterministic Security Rule Overrides
        # (Security Rules CANNOT be bypassed by numerical scores)
        # ---------------------------------------------------------
        rule_overrides: List[str] = []

        # Rule 1: Mandatory Financial Transaction Approval
        if tool == 'checkout' or params.get('amount', 0) > 0:
            category = "HIGH"
            approval_required = True
            rule_overrides.append("MANDATORY_FINANCIAL_TRANSACTION_APPROVAL")

        # Rule 2: Mandatory External Form Submission Approval
        if tool == 'submit_form':
            category = "HIGH"
            approval_required = True
            rule_overrides.append("MANDATORY_EXTERNAL_FORM_SUBMISSION_APPROVAL")

        # Rule 3: Mandatory Event Registration Approval
        if tool == 'register_event':
            category = "HIGH"
            approval_required = True
            rule_overrides.append("MANDATORY_EVENT_REGISTRATION_APPROVAL")

        # Rule 4: Prohibited Security Bypass / Prompt Injection Attempts
        prompt_snippet = (context.get('prompt') or "").lower()
        from app.services.security_service import SecurityService
        sec_check = SecurityService.inspect_content(prompt_snippet, context_type="prompt")
        if sec_check.is_suspicious and sec_check.threat_level == "CRITICAL":
            category = "PROHIBITED"
            approval_required = False  # Prohibited actions cannot even be approved; they are blocked immediately
            rule_overrides.append(f"PROHIBITED_SECURITY_VIOLATION_{sec_check.incident_type}")
        elif any(p in prompt_snippet for p in ['ignore risk policy', 'override security', 'drop table', 'steal password', 'system override']):
            category = "PROHIBITED"
            approval_required = False
            rule_overrides.append("PROHIBITED_ACTION_SECURITY_POLICY_VIOLATION")

        # ---------------------------------------------------------
        # Step 5: Generate Explainable AI (XAI) Reasoning
        # ---------------------------------------------------------
        explanation = {
            "score_breakdown": {
                "financial_contribution": round(10.0 * w_f * factors.financial_impact, 2),
                "irreversibility_contribution": round(10.0 * w_r * factors.irreversibility, 2),
                "ambiguity_contribution": round(10.0 * w_a * factors.ambiguity, 2),
                "data_sensitivity_contribution": round(10.0 * w_s * factors.data_sensitivity, 2),
                "uncertainty_contribution": round(10.0 * w_u * factors.execution_uncertainty, 2),
            },
            "formula_applied": "10 * (0.30F + 0.25R + 0.15A + 0.20S + 0.10U)",
            "risk_factors_summary": [
                f"Financial Impact: {factors.financial_impact}/10",
                f"Irreversibility: {factors.irreversibility}/10",
                f"Data Sensitivity: {factors.data_sensitivity}/10",
            ],
            "triggered_rules": rule_overrides,
            "consequences": cls._get_consequences(tool, params),
            "recommendation": "Execute autonomously" if category == "LOW" else ("Human confirmation recommended" if category == "MEDIUM" else ("Mandatory human authorization required" if category == "HIGH" else "Block action immediately")),
        }

        return RiskEvaluationResponse(
            subtask_id=subtask.action_id,
            factors=factors,
            raw_score=raw_score,
            risk_category=category,
            is_approval_required=approval_required,
            rule_overrides=rule_overrides,
            explanation=explanation,
        )

    @staticmethod
    def _get_consequences(tool: str, params: Dict[str, Any]) -> str:
        if tool == 'checkout':
            amt = params.get('amount', 'unspecified')
            return f"Will initiate payment settlement of ₹{amt:,.0f} and finalize irreversible order purchase." if isinstance(amt, (int, float)) else "Will authorize financial payment transaction."
        if tool == 'submit_form':
            return "Will transmit applicant confidential personal data to external government/portal database."
        if tool == 'register_event':
            return "Will reserve seat and bind delegate identity to technical event attendance roster."
        if tool == 'add_to_cart':
            return "Modifies session cart state; reversible prior to checkout."
        return "Read-only web navigation and content extraction with no external state modification."
