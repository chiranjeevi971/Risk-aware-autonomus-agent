const { AI_SERVICE_URL, SERVICE_API_KEY, MOCK_SITES_URL } = require('../config/constants');

/**
 * AI Service HTTP Client
 * Interacts with FastAPI AI Microservice for NLU and Task Planning
 */
class AIClient {
  constructor(baseUrl = AI_SERVICE_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async analyzeNLU(prompt, userContext = {}) {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/nlu/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Key': SERVICE_API_KEY,
        },
        body: JSON.stringify({ prompt, user_context: userContext }),
      });

      if (!response.ok) {
        throw new Error(`AI Service NLU returned status ${response.status}`);
      }

      return await response.json();
    } catch (err) {
      console.warn(`[AI CLIENT] Using local fallback analyzer: ${err.message}`);
      return this._fallbackNLU(prompt);
    }
  }

  async generatePlan(taskId, prompt, nluResult, userPreferences = {}) {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/planner/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Key': SERVICE_API_KEY,
        },
        body: JSON.stringify({
          task_id: taskId,
          prompt,
          nlu_result: nluResult,
          user_preferences: userPreferences,
        }),
      });

      if (!response.ok) {
        throw new Error(`AI Service Planner returned status ${response.status}`);
      }

      return await response.json();
    } catch (err) {
      console.warn(`[AI CLIENT] Using local fallback planner: ${err.message}`);
      return this._fallbackPlanner(taskId, prompt, nluResult);
    }
  }

  _fallbackNLU(prompt) {
    const lower = prompt.toLowerCase();
    let category = 'GENERAL';
    let intent = 'GENERAL_QUERY';
    const constraints = [];
    const missingInfo = [];
    let requiresClarification = false;
    let clarificationQuestion = null;

    if (lower.includes('ask before') || lower.includes('request permission') || lower.includes('after approval')) {
      constraints.push('REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT');
    }
    if (lower.includes('compare')) constraints.push('COMPARE_PRODUCTS');
    if (lower.includes('cheapest')) constraints.push('SORT_BY_LOWEST_PRICE');

    let budget = null;
    const bMatch = prompt.match(/(?:under|below|max|₹|rs\.?)\s*([0-9,]+)/i);
    if (bMatch) budget = parseFloat(bMatch[1].replace(/,/g, ''));

    if (lower.includes('smartphone') || lower.includes('phone') || lower.includes('cart') || lower.includes('product')) {
      category = 'ECOMMERCE';
      intent = (lower.includes('cart') || lower.includes('purchase')) ? 'PURCHASE_PRODUCT' : 'SEARCH_COMPARE_PRODUCTS';
    } else if (lower.includes('flight')) {
      category = 'TRAVEL';
      intent = 'SEARCH_FLIGHTS';
      if (!lower.includes('from') || !lower.includes('to')) {
        requiresClarification = true;
        missingInfo.push('origin', 'destination', 'travel_date');
        clarificationQuestion = 'To search flights accurately, please provide the missing details: origin, destination, travel_date.';
      }
    } else if (lower.includes('hotel')) {
      category = 'HOSPITALITY';
      intent = 'SEARCH_HOTELS';
    } else if (lower.includes('event')) {
      category = 'EVENTS';
      intent = lower.includes('register') ? 'REGISTER_EVENT' : 'SEARCH_EVENTS';
    } else if (lower.includes('application form') || lower.includes('apply')) {
      category = 'PORTAL';
      intent = 'FILL_APPLICATION_FORM';
    }

    return {
      intent,
      category,
      entities: { max_budget: budget, approval_required: constraints.includes('REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT') },
      budget,
      dates: lower.includes('tomorrow') ? ['tomorrow'] : [],
      locations: lower.includes('hyderabad') ? ['Visakhapatnam', 'Hyderabad'] : [],
      quantities: [],
      user_constraints: constraints,
      missing_information: missingInfo,
      requires_clarification: requiresClarification,
      clarification_question: clarificationQuestion,
    };
  }

  _fallbackPlanner(taskId, prompt, nlu) {
    const mockBase = MOCK_SITES_URL || 'http://localhost:4000';
    const subtasks = [];
    let estRisk = 'LOW';

    if (nlu.category === 'ECOMMERCE') {
      subtasks.push({
        action_id: 'act_01',
        step_order: 1,
        action_name: 'Navigate to ShopEasy Store',
        description: 'Open ShopEasy online store portal',
        target_app: 'ShopEasy E-Commerce',
        target_url: `${mockBase}/ecommerce`,
        required_tool: 'navigate',
        input_params: { url: `${mockBase}/ecommerce` },
        dependencies: [],
        expected_outcome: 'ShopEasy homepage loaded',
        execution_status: 'PENDING',
      });
      subtasks.push({
        action_id: 'act_02',
        step_order: 2,
        action_name: 'Search Smartphone Catalog',
        description: 'Search for smartphones with budget filter',
        target_app: 'ShopEasy E-Commerce',
        target_url: `${mockBase}/ecommerce`,
        required_tool: 'search',
        input_params: { query: 'smartphone', max_price: nlu.budget || 20000 },
        dependencies: ['act_01'],
        expected_outcome: 'Product results displayed under budget',
        execution_status: 'PENDING',
      });

      if (nlu.intent === 'PURCHASE_PRODUCT') {
        estRisk = 'HIGH';
        subtasks.push({
          action_id: 'act_03',
          step_order: 3,
          action_name: 'Add Selected Item to Cart',
          description: 'Add matching smartphone to cart',
          target_app: 'ShopEasy E-Commerce',
          target_url: `${mockBase}/ecommerce`,
          required_tool: 'add_to_cart',
          input_params: { product_id: 'prod-phone-01', quantity: 1 },
          dependencies: ['act_02'],
          expected_outcome: 'Item added to cart',
          execution_status: 'PENDING',
        });
        subtasks.push({
          action_id: 'act_04',
          step_order: 4,
          action_name: 'Authorize & Execute Order Checkout',
          description: 'Finalize payment settlement and purchase item',
          target_app: 'ShopEasy E-Commerce',
          target_url: `${mockBase}/ecommerce`,
          required_tool: 'checkout',
          input_params: { amount: nlu.budget || 17999, cart_id: 'cart_active' },
          dependencies: ['act_03'],
          expected_outcome: 'Order confirmed with reference number',
          execution_status: 'PENDING',
        });
      } else {
        subtasks.push({
          action_id: 'act_03',
          step_order: 3,
          action_name: 'Compare Top Rated Products',
          description: 'Extract specs and ratings of qualifying products',
          target_app: 'ShopEasy E-Commerce',
          target_url: `${mockBase}/ecommerce`,
          required_tool: 'compare',
          input_params: { item_count: 3 },
          dependencies: ['act_02'],
          expected_outcome: 'Comparison matrix compiled',
          execution_status: 'PENDING',
        });
      }
    } else if (nlu.category === 'EVENTS') {
      estRisk = 'HIGH';
      subtasks.push({
        action_id: 'act_01',
        step_order: 1,
        action_name: 'Navigate to Events Portal',
        description: 'Open TechConf events platform',
        target_app: 'TechConf Events',
        target_url: `${mockBase}/events`,
        required_tool: 'navigate',
        input_params: { url: `${mockBase}/events` },
        dependencies: [],
        expected_outcome: 'Events portal loaded',
        execution_status: 'PENDING',
      });
      subtasks.push({
        action_id: 'act_02',
        step_order: 2,
        action_name: 'Discover Upcoming Events',
        description: 'Scan upcoming technical conferences',
        target_app: 'TechConf Events',
        target_url: `${mockBase}/events`,
        required_tool: 'search',
        input_params: { category: 'technical' },
        dependencies: ['act_01'],
        expected_outcome: 'Events list retrieved',
        execution_status: 'PENDING',
      });
      subtasks.push({
        action_id: 'act_03',
        step_order: 3,
        action_name: 'Register Attendee for Event',
        description: 'Submit delegate registration (Requires human approval)',
        target_app: 'TechConf Events',
        target_url: `${mockBase}/events`,
        required_tool: 'register_event',
        input_params: { event_id: 'event-ai-2026', attendee_email: 'student@demo.edu' },
        dependencies: ['act_02'],
        expected_outcome: 'Registration verified with delegate pass',
        execution_status: 'PENDING',
      });
    } else if (nlu.category === 'PORTAL') {
      estRisk = 'HIGH';
      subtasks.push({
        action_id: 'act_01',
        step_order: 1,
        action_name: 'Navigate to Application Portal',
        description: 'Open ApplyGov online portal',
        target_app: 'ApplyGov Portal',
        target_url: `${mockBase}/portal`,
        required_tool: 'navigate',
        input_params: { url: `${mockBase}/portal` },
        dependencies: [],
        expected_outcome: 'Application form loaded',
        execution_status: 'PENDING',
      });
      subtasks.push({
        action_id: 'act_02',
        step_order: 2,
        action_name: 'Auto-fill Application Form Fields',
        description: 'Fill in applicant credentials without submitting',
        target_app: 'ApplyGov Portal',
        target_url: `${mockBase}/portal`,
        required_tool: 'fill_form',
        input_params: { full_name: 'Academic Researcher', email: 'student@demo.edu', purpose: 'Major Project Evaluation' },
        dependencies: ['act_01'],
        expected_outcome: 'Form fields populated with validated inputs',
        execution_status: 'PENDING',
      });
      subtasks.push({
        action_id: 'act_03',
        step_order: 3,
        action_name: 'Submit Application Form',
        description: 'Submit application (Requires explicit human approval)',
        target_app: 'ApplyGov Portal',
        target_url: `${mockBase}/portal`,
        required_tool: 'submit_form',
        input_params: { form_id: 'app-form-2026', confirm_submission: true },
        dependencies: ['act_02'],
        expected_outcome: 'Application acknowledged with tracking ID',
        execution_status: 'PENDING',
      });
    } else {
      // General fallback
      subtasks.push({
        action_id: 'act_01',
        step_order: 1,
        action_name: 'Navigate to Target Application',
        description: `Open web portal for ${nlu.category}`,
        target_app: `${nlu.category} Portal`,
        target_url: `${mockBase}/${nlu.category.toLowerCase()}`,
        required_tool: 'navigate',
        input_params: { url: `${mockBase}/${nlu.category.toLowerCase()}` },
        dependencies: [],
        expected_outcome: 'Portal homepage loaded',
        execution_status: 'PENDING',
      });
      subtasks.push({
        action_id: 'act_02',
        step_order: 2,
        action_name: `Execute ${nlu.intent}`,
        description: `Perform primary operation for prompt: ${prompt}`,
        target_app: `${nlu.category} Portal`,
        target_url: `${mockBase}/${nlu.category.toLowerCase()}`,
        required_tool: 'search',
        input_params: { query: prompt, max_price: nlu.budget },
        dependencies: ['act_01'],
        expected_outcome: 'Operation results returned',
        execution_status: 'PENDING',
      });
    }

    return {
      task_id: taskId,
      goal: `Execute ${nlu.intent}`,
      subtasks,
      plan_validation_status: 'VALID',
      validation_errors: [],
      estimated_risk_level: estRisk,
    };
  }
}

module.exports = new AIClient();
