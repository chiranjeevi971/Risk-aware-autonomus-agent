const browserManager = require('./browserManager');
const outcomeVerifier = require('./outcomeVerifier');
const PromptGuard = require('../security/promptGuard');
const SecurityIncidentService = require('../services/securityIncidentService');

class ExecutionEngine {
  /**
   * Execute a single subtask through policy-controlled Playwright automation
   */
  async executeSubtask(page, subtask, taskId) {
    const { action_id, required_tool, target_url, input_params = {}, expected_outcome } = subtask;

    try {
      // Security Gate 1: Tool Allowlist Enforcement
      if (!PromptGuard.isToolAllowed(required_tool)) {
        await SecurityIncidentService.recordIncident({
          taskId,
          incidentType: 'TOOL_ALLOWLIST_VIOLATION',
          threatLevel: 'CRITICAL',
          triggerPayload: `Attempted invocation of unauthorized tool: '${required_tool}'`,
          mitigationAction: 'BLOCK_UNAUTHORIZED_TOOL_INVOCATION',
        });
        return {
          success: false,
          actionId: action_id,
          tool: required_tool,
          error: `Security Violation: Tool '${required_tool}' is not in the authorized tool allowlist.`,
          verification: {
            status: 'FAILED',
            evidence: `Unauthorized tool blocked by security perimeter: ${required_tool}`,
          },
          screenshot: null,
        };
      }

      // Security Gate 2: Domain Allowlist & SSRF Defense
      if (target_url && !PromptGuard.isDomainAllowed(target_url)) {
        await SecurityIncidentService.recordIncident({
          taskId,
          incidentType: 'DOMAIN_ALLOWLIST_OR_SSRF_VIOLATION',
          threatLevel: 'CRITICAL',
          triggerPayload: `Attempted navigation to unauthorized/SSRF target: '${target_url}'`,
          mitigationAction: 'BLOCK_UNAUTHORIZED_TARGET_URL',
        });
        return {
          success: false,
          actionId: action_id,
          tool: required_tool,
          error: `Security Violation: Target URL '${target_url}' is not in the authorized domain allowlist or violates SSRF protection.`,
          verification: {
            status: 'FAILED',
            evidence: `Unauthorized domain navigation blocked by policy engine: ${target_url}`,
          },
          screenshot: null,
        };
      }

      let executionResult = null;

      switch (required_tool) {
        case 'navigate': {
          await page.goto(target_url, { waitUntil: 'domcontentloaded', timeout: 15000 });
          // Short delay to ensure client-side rendering settles
          await page.waitForTimeout(300);
          executionResult = { navigatedTo: target_url };
          break;
        }

        case 'search': {
          // If not already on target page, navigate
          if (!page.url().includes(new URL(target_url).pathname)) {
            await page.goto(target_url, { waitUntil: 'domcontentloaded', timeout: 15000 });
            await page.waitForTimeout(300);
          }

          // Case A: E-Commerce Search
          if (page.url().includes('/ecommerce')) {
            await page.waitForSelector('#search-input', { timeout: 5000 });
            if (input_params.query) {
              await page.locator('#search-input').fill(input_params.query);
            }
            if (input_params.max_price) {
              await page.locator('#price-filter').fill(String(input_params.max_price));
            }
            await page.locator('#search-button').click();
            await page.waitForTimeout(300);
            await page.waitForSelector('#product-tbody tr', { timeout: 5000 });
            executionResult = { filtered: true, criteria: input_params };
          }
          // Case B: Flight Search
          else if (page.url().includes('/flight')) {
            await page.waitForSelector('#origin-input', { timeout: 5000 });
            if (input_params.origin) {
              await page.locator('#origin-input').fill(input_params.origin);
            }
            if (input_params.destination) {
              await page.locator('#dest-input').fill(input_params.destination);
            }
            await page.locator('#search-flights-btn').click();
            await page.waitForTimeout(300);
            await page.waitForSelector('#flight-tbody tr', { timeout: 5000 });
            executionResult = { flightsSearched: true };
          }
          // Case C: Hotel Search
          else if (page.url().includes('/hotel')) {
            await page.waitForSelector('#hotel-city', { timeout: 5000 });
            if (input_params.location) {
              await page.locator('#hotel-city').fill(input_params.location);
            }
            if (input_params.max_rate_per_night) {
              await page.locator('#hotel-budget').fill(String(input_params.max_rate_per_night));
            }
            await page.locator('#search-hotels-btn').click();
            await page.waitForTimeout(300);
            await page.waitForSelector('#hotel-tbody tr', { timeout: 5000 });
            executionResult = { hotelsSearched: true };
          }
          // Case D: Events Search
          else if (page.url().includes('/events')) {
            await page.waitForSelector('#events-tbody tr', { timeout: 5000 });
            executionResult = { eventsListed: true };
          }
          break;
        }

        case 'compare': {
          if (page.url().includes('/ecommerce')) {
            await page.waitForSelector('#compare-button', { timeout: 5000 });
            await page.locator('#compare-button').click();
            await page.waitForSelector('#comparison-card', { state: 'visible', timeout: 5000 });
            executionResult = { comparisonMatrixGenerated: true };
          }
          break;
        }

        case 'add_to_cart': {
          if (page.url().includes('/ecommerce')) {
            const addBtn = page.locator('button[aria-label="Add to Cart"]').first();
            await addBtn.click();
            await page.waitForSelector('#checkout-card', { state: 'visible', timeout: 5000 });
            executionResult = { itemAddedToCart: true };
          }
          break;
        }

        case 'checkout': {
          if (page.url().includes('/ecommerce')) {
            await page.locator('#pay-now-button').click();
            await page.waitForSelector('#order-result div', { timeout: 5000 });
            executionResult = { checkoutExecuted: true };
          }
          break;
        }

        case 'fill_form': {
          if (!page.url().includes('/portal')) {
            await page.goto(target_url, { waitUntil: 'domcontentloaded' });
            await page.waitForTimeout(300);
          }
          await page.waitForSelector('#applicant-name', { timeout: 5000 });
          await page.locator('#applicant-name').fill(input_params.full_name || 'Academic Researcher');
          await page.locator('#applicant-email').fill(input_params.email || 'student@demo.edu');
          await page.locator('#applicant-purpose').fill(input_params.purpose || 'Autonomous Agent Major Project Demo');
          executionResult = { formFilled: true, submitted: false };
          break;
        }

        case 'submit_form': {
          await page.locator('#submit-form-button').click();
          await page.waitForSelector('#submission-result div', { timeout: 5000 });
          executionResult = { formSubmitted: true };
          break;
        }

        case 'register_event': {
          const eventsUrl = target_url.replace(/\/register$/, '');
          await page.goto(eventsUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await page.waitForTimeout(300);
          await page.waitForSelector('button[aria-label="Register Event"]', { timeout: 5000 });
          const regBtn = page.locator('button[aria-label="Register Event"]').first();
          await regBtn.click();
          await page.waitForSelector('#reg-result div', { timeout: 5000 });
          executionResult = { eventRegistered: true };
          break;
        }

        case 'extract_data': {
          const bodyText = await page.innerText('body');
          const secInspection = PromptGuard.inspectWebContent(bodyText, 'web_dom');
          if (secInspection.isSuspicious) {
            await SecurityIncidentService.recordIncident({
              taskId,
              incidentType: secInspection.incidentType,
              threatLevel: secInspection.threatLevel,
              triggerPayload: secInspection.trigger,
              mitigationAction: secInspection.mitigation,
            });
          }
          executionResult = {
            textSnippet: secInspection.sanitizedContent.substring(0, 300),
            isQuarantined: secInspection.isSuspicious,
            boundaryWrapped: secInspection.boundaryWrapped,
          };
          break;
        }

        default:
          throw new Error(`Unsupported automation tool: ${required_tool}`);
      }

      // Step 2: Capture Live Verification Screenshot
      const screenshot = await browserManager.captureScreenshot(page, taskId, action_id);

      // Step 3: Verify Outcome against Expected Condition
      const verification = await outcomeVerifier.verifyOutcome(page, required_tool, expected_outcome);

      return {
        success: verification.status === 'SUCCESS',
        actionId: action_id,
        tool: required_tool,
        executionResult,
        verification,
        screenshot,
      };
    } catch (err) {
      console.error(`[EXECUTION ENGINE ERROR in ${action_id} (${required_tool})]:`, err.message);
      const screenshot = await browserManager.captureScreenshot(page, taskId, action_id);
      return {
        success: false,
        actionId: action_id,
        tool: required_tool,
        error: err.message,
        verification: { status: 'FAILED', evidence: err.message },
        screenshot,
      };
    }
  }
}

module.exports = new ExecutionEngine();
