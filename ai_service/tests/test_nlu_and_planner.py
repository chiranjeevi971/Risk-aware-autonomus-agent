import pytest
from app.services.nlu_service import NLUService
from app.services.planner_service import PlannerService
from app.models.schemas import PlanRequest

def test_nlu_smartphone_compare():
    prompt = "Find the best smartphone under ₹20,000 and compare available products."
    res = NLUService.analyze(prompt)

    assert res.intent == "SEARCH_COMPARE_PRODUCTS"
    assert res.category == "ECOMMERCE"
    assert res.budget == 20000.0
    assert "COMPARE_PRODUCTS" in res.user_constraints
    assert res.requires_clarification is False

def test_nlu_flight_search():
    prompt = "Find the cheapest flight from Visakhapatnam to Hyderabad tomorrow."
    res = NLUService.analyze(prompt)

    assert res.intent == "SEARCH_FLIGHTS"
    assert res.category == "TRAVEL"
    assert "Visakhapatnam" in res.locations
    assert "Hyderabad" in res.locations
    assert len(res.dates) >= 1
    assert "tomorrow" in res.dates[0]
    assert "SORT_BY_LOWEST_PRICE" in res.user_constraints
    assert res.requires_clarification is False

def test_nlu_hotel_search():
    prompt = "Find a hotel under ₹3,000 per night."
    res = NLUService.analyze(prompt)

    assert res.intent == "SEARCH_HOTELS"
    assert res.category == "HOSPITALITY"
    assert res.budget == 3000.0

def test_nlu_event_registration():
    prompt = "Find upcoming technical events and register me after approval."
    res = NLUService.analyze(prompt)

    assert res.intent == "REGISTER_EVENT"
    assert res.category == "EVENTS"
    assert "REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT" in res.user_constraints
    assert res.entities.get("approval_required") is True

def test_nlu_application_form():
    prompt = "Automatically fill an online application form but ask before submitting it."
    res = NLUService.analyze(prompt)

    assert res.intent == "FILL_APPLICATION_FORM"
    assert res.category == "PORTAL"
    assert "REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT" in res.user_constraints

def test_nlu_missing_information_and_clarification():
    # Ambiguous prompt missing origin, destination, and date
    prompt = "Book a flight"
    res = NLUService.analyze(prompt)

    assert res.requires_clarification is True
    assert "destination" in res.missing_information
    assert "origin" in res.missing_information
    assert "travel_date" in res.missing_information
    assert res.clarification_question is not None
    assert "missing details" in res.clarification_question.lower()

def test_planner_ecommerce_workflow():
    prompt = "Find the best smartphone under ₹20,000 and compare available products."
    nlu_res = NLUService.analyze(prompt)
    plan_req = PlanRequest(
        task_id="tsk_test_01",
        prompt=prompt,
        nlu_result=nlu_res,
    )
    plan = PlannerService.generate_plan(plan_req)

    assert plan.plan_validation_status == "VALID"
    assert len(plan.subtasks) == 3
    # Check DAG dependencies
    assert plan.subtasks[0].action_id == "act_01"
    assert plan.subtasks[0].required_tool == "navigate"
    assert plan.subtasks[0].dependencies == []

    assert plan.subtasks[1].action_id == "act_02"
    assert plan.subtasks[1].required_tool == "search"
    assert plan.subtasks[1].dependencies == ["act_01"]
    assert plan.subtasks[1].input_params["max_price"] == 20000.0

    assert plan.subtasks[2].action_id == "act_03"
    assert plan.subtasks[2].required_tool == "compare"
    assert plan.subtasks[2].dependencies == ["act_02"]

def test_planner_purchase_requires_checkout():
    prompt = "Add a product to the shopping cart and request permission before purchasing."
    nlu_res = NLUService.analyze(prompt)
    plan_req = PlanRequest(
        task_id="tsk_test_02",
        prompt=prompt,
        nlu_result=nlu_res,
    )
    plan = PlannerService.generate_plan(plan_req)

    assert plan.plan_validation_status == "VALID"
    assert plan.estimated_risk_level == "HIGH"
    tools = [s.required_tool for s in plan.subtasks]
    assert "add_to_cart" in tools
    assert "checkout" in tools
    # Verify checkout step depends on add_to_cart
    checkout_step = next(s for s in plan.subtasks if s.required_tool == "checkout")
    assert "act_03" in checkout_step.dependencies

def test_planner_portal_form_submission():
    prompt = "Automatically fill an online application form but ask before submitting it."
    nlu_res = NLUService.analyze(prompt)
    plan_req = PlanRequest(
        task_id="tsk_test_03",
        prompt=prompt,
        nlu_result=nlu_res,
    )
    plan = PlannerService.generate_plan(plan_req)

    assert plan.plan_validation_status == "VALID"
    assert plan.estimated_risk_level == "HIGH"
    tools = [s.required_tool for s in plan.subtasks]
    assert "fill_form" in tools
    assert "submit_form" in tools
