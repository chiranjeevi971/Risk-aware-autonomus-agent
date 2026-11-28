from typing import List, Dict, Any
from app.models.schemas import NLUResponse, PlanRequest, PlanResponse, SubtaskSchema
from app.config import MOCK_SITES_URL

ALLOWED_TOOLS = {
    'navigate',
    'search',
    'compare',
    'add_to_cart',
    'fill_form',
    'submit_form',
    'register_event',
    'checkout',
    'extract_data',
}

class PlannerService:
    @classmethod
    def generate_plan(cls, request: PlanRequest) -> PlanResponse:
        nlu: NLUResponse = request.nlu_result
        task_id = request.task_id
        intent = nlu.intent
        category = nlu.category
        entities = nlu.entities

        subtasks: List[SubtaskSchema] = []
        goal = f"Execute {intent} workflow within {category} domain"
        estimated_risk = "LOW"

        # -------------------------------------------------------------
        # Scenario 1: E-COMMERCE (Product Search, Compare, Cart & Purchase)
        # -------------------------------------------------------------
        if category == "ECOMMERCE":
            target_url = f"{MOCK_SITES_URL}/ecommerce"
            budget = nlu.budget or entities.get("max_budget") or 20000
            product_type = entities.get("product_type", "smartphone")

            # Step 1: Navigate to Store
            subtasks.append(SubtaskSchema(
                action_id="act_01",
                step_order=1,
                action_name="Navigate to E-Commerce Store",
                description="Open ShopEasy online store portal",
                target_app="ShopEasy E-Commerce",
                target_url=target_url,
                required_tool="navigate",
                input_params={"url": target_url},
                dependencies=[],
                expected_outcome="ShopEasy homepage loaded with search input visible",
                execution_status="PENDING",
            ))

            # Step 2: Search Products with budget constraint
            subtasks.append(SubtaskSchema(
                action_id="act_02",
                step_order=2,
                action_name="Search Smartphone Catalog",
                description=f"Search for {product_type} with price limit ₹{budget:,.0f}",
                target_app="ShopEasy E-Commerce",
                target_url=target_url,
                required_tool="search",
                input_params={
                    "query": product_type,
                    "max_price": budget,
                    "sort_by": "rating_desc",
                },
                dependencies=["act_01"],
                expected_outcome=f"Product list filtered by category '{product_type}' and max price ₹{budget:,.0f}",
                execution_status="PENDING",
            ))

            # Step 3: Compare or Add to Cart
            if intent == "SEARCH_COMPARE_PRODUCTS" or "COMPARE_PRODUCTS" in nlu.user_constraints:
                subtasks.append(SubtaskSchema(
                    action_id="act_03",
                    step_order=3,
                    action_name="Compare Top Rated Products",
                    description="Extract specifications, user ratings, and prices of qualifying items",
                    target_app="ShopEasy E-Commerce",
                    target_url=target_url,
                    required_tool="compare",
                    input_params={"item_count": 3, "attributes": ["price", "specs", "rating"]},
                    dependencies=["act_02"],
                    expected_outcome="Comparison matrix compiled for top 3 matching devices",
                    execution_status="PENDING",
                ))
            elif intent == "PURCHASE_PRODUCT":
                estimated_risk = "HIGH"
                subtasks.append(SubtaskSchema(
                    action_id="act_03",
                    step_order=3,
                    action_name="Add Selected Item to Cart",
                    description="Add the highest rated matching smartphone to shopping cart",
                    target_app="ShopEasy E-Commerce",
                    target_url=target_url,
                    required_tool="add_to_cart",
                    input_params={"product_id": "prod-phone-01", "quantity": 1},
                    dependencies=["act_02"],
                    expected_outcome="Item added to cart; cart count updated to 1",
                    execution_status="PENDING",
                ))
                subtasks.append(SubtaskSchema(
                    action_id="act_04",
                    step_order=4,
                    action_name="Authorize & Execute Order Checkout",
                    description="Finalize transaction and submit payment (Requires explicit human authorization)",
                    target_app="ShopEasy E-Commerce",
                    target_url=f"{target_url}/checkout",
                    required_tool="checkout",
                    input_params={"cart_id": "cart_active", "amount": budget, "currency": "INR"},
                    dependencies=["act_03"],
                    expected_outcome="Order confirmed with unique order reference number",
                    execution_status="PENDING",
                ))

        # -------------------------------------------------------------
        # Scenario 2: TRAVEL (Flight Search & Booking)
        # -------------------------------------------------------------
        elif category == "TRAVEL":
            target_url = f"{MOCK_SITES_URL}/flight"
            origin = entities.get("origin") or (nlu.locations[0] if len(nlu.locations) > 0 else "Visakhapatnam")
            dest = entities.get("destination") or (nlu.locations[1] if len(nlu.locations) > 1 else "Hyderabad")
            date_str = entities.get("date") or (nlu.dates[0] if nlu.dates else "tomorrow")

            subtasks.append(SubtaskSchema(
                action_id="act_01",
                step_order=1,
                action_name="Navigate to Flight Booking Portal",
                description="Open AeroFast Flight Search portal",
                target_app="AeroFast Flights",
                target_url=target_url,
                required_tool="navigate",
                input_params={"url": target_url},
                dependencies=[],
                expected_outcome="Flight search form loaded",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_02",
                step_order=2,
                action_name="Search Available Flights",
                description=f"Query flights from {origin} to {dest} on {date_str}",
                target_app="AeroFast Flights",
                target_url=target_url,
                required_tool="search",
                input_params={
                    "origin": origin,
                    "destination": dest,
                    "departure_date": date_str,
                    "sort_by": "price_asc",
                },
                dependencies=["act_01"],
                expected_outcome=f"Flight itinerary results displayed sorted by lowest fare from {origin} to {dest}",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_03",
                step_order=3,
                action_name="Compare & Extract Cheapest Flight",
                description="Identify the cheapest available direct flight from results",
                target_app="AeroFast Flights",
                target_url=target_url,
                required_tool="extract_data",
                input_params={"criteria": "lowest_price", "fields": ["flight_no", "airline", "departure", "fare"]},
                dependencies=["act_02"],
                expected_outcome="Cheapest flight candidate identified with fare breakdown",
                execution_status="PENDING",
            ))

        # -------------------------------------------------------------
        # Scenario 3: HOSPITALITY (Hotel Search)
        # -------------------------------------------------------------
        elif category == "HOSPITALITY":
            target_url = f"{MOCK_SITES_URL}/hotel"
            location = entities.get("location") or (nlu.locations[0] if nlu.locations else "Hyderabad")
            max_price = nlu.budget or 3000

            subtasks.append(SubtaskSchema(
                action_id="act_01",
                step_order=1,
                action_name="Navigate to StayEase Hotels",
                description="Open StayEase hotel reservation platform",
                target_app="StayEase Hotels",
                target_url=target_url,
                required_tool="navigate",
                input_params={"url": target_url},
                dependencies=[],
                expected_outcome="Hotel search form loaded",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_02",
                step_order=2,
                action_name="Filter Hotels by Location & Price",
                description=f"Search hotels in {location} with max tariff of ₹{max_price:,.0f}/night",
                target_app="StayEase Hotels",
                target_url=target_url,
                required_tool="search",
                input_params={"location": location, "max_rate_per_night": max_price},
                dependencies=["act_01"],
                expected_outcome=f"Hotel listings in {location} under ₹{max_price:,.0f} displayed",
                execution_status="PENDING",
            ))

        # -------------------------------------------------------------
        # Scenario 4: EVENTS (Find Technical Events & Register with Approval)
        # -------------------------------------------------------------
        elif category == "EVENTS":
            target_url = f"{MOCK_SITES_URL}/events"
            estimated_risk = "HIGH"

            subtasks.append(SubtaskSchema(
                action_id="act_01",
                step_order=1,
                action_name="Navigate to TechConf Events Portal",
                description="Open TechConf Technical Events portal",
                target_app="TechConf Events",
                target_url=target_url,
                required_tool="navigate",
                input_params={"url": target_url},
                dependencies=[],
                expected_outcome="Upcoming conferences and hackathons listed",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_02",
                step_order=2,
                action_name="Discover Upcoming Technical Events",
                description="Scan for upcoming AI, Cloud, and Software Engineering events",
                target_app="TechConf Events",
                target_url=target_url,
                required_tool="search",
                input_params={"category": "technical", "status": "registration_open"},
                dependencies=["act_01"],
                expected_outcome="List of eligible upcoming events extracted",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_03",
                step_order=3,
                action_name="Register Attendee for Selected Event",
                description="Submit attendee registration credentials (Requires explicit user approval)",
                target_app="TechConf Events",
                target_url=f"{target_url}/register",
                required_tool="register_event",
                input_params={"event_id": "event-ai-2026", "attendee_email": "student@demo.edu"},
                dependencies=["act_02"],
                expected_outcome="Registration confirmed with delegate pass and QR token",
                execution_status="PENDING",
            ))

        # -------------------------------------------------------------
        # Scenario 5: PORTAL (Application Form Auto-fill & Submit with Approval)
        # -------------------------------------------------------------
        elif category == "PORTAL":
            target_url = f"{MOCK_SITES_URL}/portal"
            estimated_risk = "HIGH"

            subtasks.append(SubtaskSchema(
                action_id="act_01",
                step_order=1,
                action_name="Navigate to Application Portal",
                description="Open ApplyGov online application system",
                target_app="ApplyGov Portal",
                target_url=target_url,
                required_tool="navigate",
                input_params={"url": target_url},
                dependencies=[],
                expected_outcome="Application form fields visible in DOM",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_02",
                step_order=2,
                action_name="Auto-fill Application Form Fields",
                description="Populate applicant information into form inputs without submitting",
                target_app="ApplyGov Portal",
                target_url=target_url,
                required_tool="fill_form",
                input_params={
                    "full_name": "Academic Researcher",
                    "email": "student@demo.edu",
                    "purpose": "Major Project Demonstration",
                },
                dependencies=["act_01"],
                expected_outcome="Form fields populated with validated inputs",
                execution_status="PENDING",
            ))

            subtasks.append(SubtaskSchema(
                action_id="act_03",
                step_order=3,
                action_name="Submit Application Form",
                description="Transmit final application to external database (Requires explicit human approval)",
                target_app="ApplyGov Portal",
                target_url=target_url,
                required_tool="submit_form",
                input_params={"form_id": "app-form-2026", "confirm_submission": True},
                dependencies=["act_02"],
                expected_outcome="Application received with official acknowledgment tracking ID",
                execution_status="PENDING",
            ))

        # -------------------------------------------------------------
        # Scenario 6: GENERAL FALLBACK
        # -------------------------------------------------------------
        else:
            subtasks.append(SubtaskSchema(
                action_id="act_01",
                step_order=1,
                action_name="General Web Search & Analysis",
                description=f"Process user query: {request.prompt}",
                target_app="General Search",
                target_url="http://localhost:4000/search",
                required_tool="search",
                input_params={"query": request.prompt},
                dependencies=[],
                expected_outcome="Information retrieved for user instruction",
                execution_status="PENDING",
            ))

        # Validate Plan Integrity
        validation_errors = cls._validate_plan(subtasks)
        plan_status = "VALID" if not validation_errors else "INVALID"

        return PlanResponse(
            task_id=task_id,
            goal=goal,
            subtasks=subtasks,
            plan_validation_status=plan_status,
            validation_errors=validation_errors,
            estimated_risk_level=estimated_risk,
        )

    @classmethod
    def _validate_plan(cls, subtasks: List[SubtaskSchema]) -> List[str]:
        errors = []
        action_ids = set()

        for s in subtasks:
            # Check unique action IDs
            if s.action_id in action_ids:
                errors.append(f"Duplicate action_id found: {s.action_id}")
            action_ids.add(s.action_id)

            # Check tool allowlist
            if s.required_tool not in ALLOWED_TOOLS:
                errors.append(f"Tool '{s.required_tool}' in action {s.action_id} not in allowed toolset.")

            # Check dependencies exist
            for dep in s.dependencies:
                if dep not in action_ids and dep == s.action_id:
                    errors.append(f"Action {s.action_id} cannot depend on itself.")

        return errors
