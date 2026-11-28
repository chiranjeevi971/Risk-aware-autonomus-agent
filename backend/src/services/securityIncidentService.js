/**
 * Security Incident Logger & Management Service (Module 9 & Module 12)
 * Persists security violations, prompt injections, and policy bypass attempts into security_incidents table.
 * Emits real-time alerts to the operator dashboard via Socket.IO.
 */

const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const { emitToUser } = require('./socketService');
const PromptGuard = require('../security/promptGuard');

class SecurityIncidentService {
  /**
   * Record a detected security incident
   */
  static async recordIncident({ taskId = null, subtaskId = null, userId = null, incidentType, threatLevel, triggerPayload, mitigationAction }) {
    const db = getDatabase();
    const incidentId = 'sec-' + uuidv4();
    const redactedPayload = PromptGuard.redactSensitiveData(triggerPayload);

    try {
      await db.run(
        `INSERT INTO security_incidents (
          id, task_id, subtask_id, incident_type, raw_payload_redacted, severity, mitigation_taken, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)`,
        [
          incidentId,
          taskId,
          subtaskId,
          incidentType,
          typeof redactedPayload === 'object' ? JSON.stringify(redactedPayload) : String(redactedPayload),
          threatLevel,
          mitigationAction,
        ]
      );

      const incidentRecord = {
        id: incidentId,
        incidentId,
        task_id: taskId,
        subtask_id: subtaskId,
        incident_type: incidentType,
        incidentType,
        severity: threatLevel,
        threat_level: threatLevel,
        threatLevel,
        raw_payload_redacted: redactedPayload,
        trigger_payload: redactedPayload,
        mitigation_taken: mitigationAction,
        mitigation_action: mitigationAction,
        mitigationAction,
        created_at: new Date().toISOString(),
        detected_at: new Date().toISOString(),
      };

      if (userId) {
        emitToUser(userId, 'security:incident', incidentRecord);
      }

      console.warn(
        `[SECURITY INCIDENT LOGGED] Level: ${threatLevel} | Type: ${incidentType} | Action: ${mitigationAction} | Task: ${taskId || 'N/A'}`
      );

      return incidentRecord;
    } catch (err) {
      console.error(`[SECURITY SERVICE ERROR] Failed to record security incident: ${err.message}`);
      return null;
    }
  }

  /**
   * Retrieve security incident history
   */
  static async getIncidents({ limit = 50, threatLevel = null, taskId = null } = {}) {
    const db = getDatabase();
    let query = 'SELECT * FROM security_incidents WHERE 1=1';
    const params = [];

    if (threatLevel) {
      params.push(threatLevel);
      query += ` AND severity = $${params.length}`;
    }

    if (taskId) {
      params.push(taskId);
      query += ` AND task_id = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1);
    params.push(limit);

    const rows = await db.all(query, params);
    return rows.map((r) => ({
      ...r,
      threat_level: r.severity,
      trigger_payload: r.raw_payload_redacted,
      mitigation_action: r.mitigation_taken,
      detected_at: r.created_at,
    }));
  }
}

module.exports = SecurityIncidentService;
