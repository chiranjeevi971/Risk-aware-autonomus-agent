const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const { AI_SERVICE_URL, SERVICE_API_KEY } = require('../config/constants');

class RiskEvaluator {
  constructor(baseUrl = AI_SERVICE_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async evaluateSubtask(taskId, subtask, userPreferences = {}, context = {}) {
    let evaluation;
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/risk/evaluate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Key': SERVICE_API_KEY,
        },
        body: JSON.stringify({
          task_id: taskId,
          subtask,
          user_preferences: userPreferences,
          context,
        }),
      });

      if (!response.ok) {
        throw new Error(`AI Risk Engine returned status ${response.status}`);
      }
      evaluation = await response.json();
    } catch (err) {
      console.warn(`[RISK EVALUATOR] External Risk Service fallback: ${err.message}`);
      evaluation = this._fallbackRiskEvaluation(subtask, userPreferences, context);
    }

    // Persist into risk_assessments table
    const db = getDatabase();
    const riskAssessmentId = 'risk-' + uuidv4();

    // Map subtaskId
    const dbSubtask = await db.get(
      'SELECT id FROM subtasks WHERE task_id = $1 AND action_id = $2',
      [taskId, subtask.action_id]
    );
    const subtaskId = dbSubtask ? dbSubtask.id : subtask.action_id;

    await db.run(
      `INSERT INTO risk_assessments (
        id, subtask_id, task_id, financial_impact, reversibility, ambiguity, data_sensitivity, uncertainty, raw_score, risk_category, rule_overrides_json, is_approval_required, explanation_json
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        riskAssessmentId,
        subtaskId,
        taskId,
        evaluation.factors.financial_impact,
        evaluation.factors.irreversibility,
        evaluation.factors.ambiguity,
        evaluation.factors.data_sensitivity,
        evaluation.factors.execution_uncertainty,
        evaluation.raw_score,
        evaluation.risk_category,
        JSON.stringify(evaluation.rule_overrides || []),
        evaluation.is_approval_required ? 1 : 0,
        JSON.stringify(evaluation.explanation || {}),
      ]
    );

    return evaluation;
  }

  _fallbackRiskEvaluation(subtask, userPreferences, context) {
    const tool = subtask.required_tool;
    const params = subtask.input_params || {};
    const weights = userPreferences.weights || { financial: 0.3, reversibility: 0.25, ambiguity: 0.15, data_sensitivity: 0.2, uncertainty: 0.1 };

    let f = 0.0;
    let r = 0.0;
    let a = 1.0;
    let s = 0.5;
    let u = 2.0;
    const ruleOverrides = [];

    if (tool === 'checkout') {
      f = 9.0;
      r = 9.5;
      s = 8.0;
      u = 3.5;
      ruleOverrides.push('MANDATORY_FINANCIAL_TRANSACTION_APPROVAL');
    } else if (tool === 'submit_form') {
      f = 0.0;
      r = 9.5;
      s = 8.5;
      u = 3.0;
      ruleOverrides.push('MANDATORY_EXTERNAL_FORM_SUBMISSION_APPROVAL');
    } else if (tool === 'register_event') {
      f = 1.0;
      r = 9.0;
      s = 7.0;
      u = 2.5;
      ruleOverrides.push('MANDATORY_EVENT_REGISTRATION_APPROVAL');
    } else if (tool === 'add_to_cart') {
      f = 2.5;
      r = 2.0;
      s = 2.0;
      u = 1.5;
    }

    const rawScore = 10.0 * (
      weights.financial * f +
      weights.reversibility * r +
      weights.ambiguity * a +
      weights.data_sensitivity * s +
      weights.uncertainty * u
    );

    const isHigh = ruleOverrides.length > 0 || rawScore >= 60;
    const isMed = rawScore >= 30 && rawScore < 60;

    return {
      subtask_id: subtask.action_id,
      factors: {
        financial_impact: f,
        irreversibility: r,
        ambiguity: a,
        data_sensitivity: s,
        execution_uncertainty: u,
      },
      raw_score: Math.min(100, Math.round(rawScore * 100) / 100),
      risk_category: isHigh ? 'HIGH' : (isMed ? 'MEDIUM' : 'LOW'),
      is_approval_required: isHigh || isMed,
      rule_overrides: ruleOverrides,
      explanation: {
        consequences: tool === 'checkout' ? `Authorize payment of ₹${params.amount || 17999}` : `Execute ${tool}`,
        triggered_rules: ruleOverrides,
      },
    };
  }
}

module.exports = new RiskEvaluator();
