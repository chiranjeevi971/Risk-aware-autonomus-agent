/**
 * Verification Engine Service (Module 8)
 * Verifies live DOM and API states post-execution to confirm whether expected outcomes occurred.
 * Categorizes results into:
 *   - SUCCESS: Definite evidence found (Order ID, PNR, Confirmation Acknowledgment, Cart Count).
 *   - FAILED: Definite error or rejection found.
 *   - UNCERTAIN: Ambiguous state (e.g. Gateway Timeout, disconnection) - MUST NOT RETRY BLINDLY.
 * Persists structured evidence in verification_results table.
 */

const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const OutcomeVerifier = require('../browser/outcomeVerifier');

class VerificationService {
  /**
   * Verify a subtask execution outcome against live browser page and expected outcome
   * @param {import('playwright').Page} page
   * @param {object} subtask - subtask model
   * @param {string} taskId
   * @param {object} [extraContext]
   * @returns {Promise<object>} verification result
   */
  static async verifySubtask(page, subtask, taskId, extraContext = {}) {
    const db = getDatabase();
    const verificationId = 'ver-' + uuidv4();
    const subtaskId = subtask.id || subtask.action_id;
    const tool = subtask.tool || subtask.required_tool;
    const expectedOutcome = subtask.expected_outcome || '';

    let outcome;
    try {
      outcome = await OutcomeVerifier.verifyOutcome(page, tool, expectedOutcome);
    } catch (err) {
      outcome = {
        status: 'UNCERTAIN',
        evidence: `DOM inspection failed during verification: ${err.message}`,
      };
    }

    // Capture screenshot as evidence if possible
    let screenshotUrl = null;
    try {
      if (page && !page.isClosed()) {
        const screenshotBuf = await page.screenshot({ fullPage: false, type: 'jpeg', quality: 50 });
        screenshotUrl = `data:image/jpeg;base64,${screenshotBuf.toString('base64')}`;
      }
    } catch (e) {
      // Screenshot capture optional
    }

    const expectedState = {
      tool,
      expectedOutcome,
      parameters: subtask.input_params || {},
    };

    const observedState = {
      status: outcome.status,
      evidence: outcome.evidence,
      referenceId: outcome.referenceId || null,
      currentUrl: page && !page.isClosed() ? page.url() : 'unknown',
      extra: extraContext,
    };

    // Persist in verification_results table
    try {
      await db.run(
        `INSERT INTO verification_results (
          id, subtask_id, task_id, verification_type, expected_state_json, observed_state_json, status, evidence_text, evidence_screenshot_url, verified_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)`,
        [
          verificationId,
          subtaskId,
          taskId,
          'DOM_AND_STATE_HEURISTIC',
          JSON.stringify(expectedState),
          JSON.stringify(observedState),
          outcome.status,
          outcome.evidence,
          screenshotUrl,
        ]
      );
    } catch (dbErr) {
      console.warn(`[VERIFICATION SERVICE] Failed to record verification: ${dbErr.message}`);
    }

    return {
      verificationId,
      subtaskId,
      taskId,
      status: outcome.status,
      evidence: outcome.evidence,
      referenceId: outcome.referenceId || null,
      observedState,
      screenshotUrl,
      verifiedAt: new Date().toISOString(),
    };
  }

  /**
   * Get all verification results for a task
   * @param {string} taskId
   */
  static async getTaskVerifications(taskId) {
    const db = getDatabase();
    const rows = await db.all(
      'SELECT * FROM verification_results WHERE task_id = $1 ORDER BY verified_at ASC',
      [taskId]
    );

    return rows.map((r) => ({
      ...r,
      expected_state: r.expected_state_json ? JSON.parse(r.expected_state_json) : null,
      observed_state: r.observed_state_json ? JSON.parse(r.observed_state_json) : null,
    }));
  }
}

module.exports = VerificationService;
