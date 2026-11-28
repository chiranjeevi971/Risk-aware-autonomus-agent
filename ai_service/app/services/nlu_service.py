import re
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from app.models.schemas import NLUResponse

class NLUService:
    @staticmethod
    def extract_budget(prompt: str) -> Optional[float]:
        # Match patterns like: under ₹20,000, below Rs 3000, under 20000, max budget 50000
        budget_patterns = [
            r'(?:under|below|less than|max|budget of)\s*(?:₹|rs\.?|inr)?\s*([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)',
            r'(?:₹|rs\.?|inr)\s*([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)',
        ]
        for pattern in budget_patterns:
            match = re.search(pattern, prompt, re.IGNORECASE)
            if match:
                raw_val = match.group(1).replace(',', '')
                try:
                    return float(raw_val)
                except ValueError:
                    pass
        return None

    @staticmethod
    def extract_locations(prompt: str) -> List[str]:
        locations = []
        # Match "from <City> to <City>" or "in <City>"
        from_to = re.search(r'from\s+([A-Za-z\s]+?)\s+to\s+([A-Za-z\s]+?)(?:\s+(?:tomorrow|today|next|on|under|for)|$)', prompt, re.IGNORECASE)
        if from_to:
            origin = from_to.group(1).strip()
            dest = from_to.group(2).strip()
            locations.extend([origin, dest])
        else:
            in_match = re.search(r'(?:in|at)\s+([A-Za-z]+)', prompt, re.IGNORECASE)
            if in_match:
                locations.append(in_match.group(1).strip())
        return locations

    @staticmethod
    def extract_dates(prompt: str) -> List[str]:
        dates = []
        if re.search(r'\btomorrow\b', prompt, re.IGNORECASE):
            tomorrow_date = (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d')
            dates.append(f"tomorrow ({tomorrow_date})")
        elif re.search(r'\btoday\b', prompt, re.IGNORECASE):
            dates.append(datetime.now().strftime('%Y-%m-%d'))
        
        # Specific date formats like YYYY-MM-DD or DD/MM/YYYY
        date_match = re.search(r'\b(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4})\b', prompt)
        if date_match:
            dates.append(date_match.group(1))
        return dates

    @classmethod
    def analyze(cls, prompt: str, user_context: Optional[Dict[str, Any]] = None) -> NLUResponse:
        cleaned = prompt.strip()
        lower = cleaned.lower()

        budget = cls.extract_budget(cleaned)
        locations = cls.extract_locations(cleaned)
        dates = cls.extract_dates(cleaned)

        quantities = []
        for q_match in re.finditer(r'\b(\d+)\s*(?:items?|tickets?|phones?|rooms?|seats?)\b', lower):
            quantities.append(int(q_match.group(1)))

        user_constraints: List[str] = []
        missing_info: List[str] = []
        requires_clarification = False
        clarification_question = None

        # Check explicit approval / constraint mentions
        if re.search(r'(?:ask before|request permission|after approval|confirm before|ask me|with approval)', lower):
            user_constraints.append("REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT")
        if "cheapest" in lower or "lowest price" in lower:
            user_constraints.append("SORT_BY_LOWEST_PRICE")
        if "compare" in lower:
            user_constraints.append("COMPARE_PRODUCTS")

        # Intent & Category Classification
        # 1. Flight Booking & Search
        if any(w in lower for w in ['flight', 'fly', 'airline', 'ticket to']):
            category = "TRAVEL"
            intent = "SEARCH_FLIGHTS"
            entities = {
                "service": "flight",
                "origin": locations[0] if len(locations) > 0 else None,
                "destination": locations[1] if len(locations) > 1 else (locations[0] if len(locations) == 1 else None),
                "date": dates[0] if dates else None,
                "budget": budget,
            }
            if not entities["destination"]:
                missing_info.append("destination")
            if not entities["date"]:
                missing_info.append("travel_date")
            if not entities["origin"]:
                missing_info.append("origin")

            if missing_info:
                requires_clarification = True
                clarification_question = f"To search flights accurately, please provide the missing details: {', '.join(missing_info)}."

        # 2. Hotel Booking & Search
        elif any(w in lower for w in ['hotel', 'stay', 'room', 'resort']):
            category = "HOSPITALITY"
            intent = "SEARCH_HOTELS"
            entities = {
                "service": "hotel",
                "location": locations[0] if locations else None,
                "budget_per_night": budget,
                "dates": dates,
            }
            if not entities["location"] and not budget:
                missing_info.append("location")
                requires_clarification = True
                clarification_question = "Which city or location would you like to find a hotel in?"

        # 3. Technical Events & Registration
        elif any(w in lower for w in ['event', 'conference', 'hackathon', 'webinar', 'workshop']):
            category = "EVENTS"
            intent = "REGISTER_EVENT" if "register" in lower else "SEARCH_EVENTS"
            entities = {
                "event_type": "technical",
                "action": "register" if "register" in lower else "search",
                "approval_required": "REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT" in user_constraints,
            }

        # 4. Online Application Forms
        elif any(w in lower for w in ['application form', 'portal', 'apply', 'form submission', 'fill form']):
            category = "PORTAL"
            intent = "FILL_APPLICATION_FORM"
            entities = {
                "action": "fill_and_submit",
                "approval_required": "REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT" in user_constraints,
            }

        # 5. E-commerce Shopping & Cart/Purchase
        elif any(w in lower for w in ['smartphone', 'phone', 'laptop', 'shopping', 'buy', 'purchase', 'cart', 'product']):
            category = "ECOMMERCE"
            if "cart" in lower or "purchase" in lower or "buy" in lower:
                intent = "PURCHASE_PRODUCT"
            else:
                intent = "SEARCH_COMPARE_PRODUCTS"

            item_type = "smartphone" if "smartphone" in lower or "phone" in lower else "product"
            entities = {
                "product_type": item_type,
                "max_budget": budget,
                "action": intent,
                "approval_required": "REQUIRE_HUMAN_APPROVAL_BEFORE_COMMIT" in user_constraints,
            }

        # 6. General / Fallback
        else:
            category = "GENERAL"
            intent = "GENERAL_QUERY"
            entities = {"raw_query": cleaned}

        return NLUResponse(
            intent=intent,
            category=category,
            entities=entities,
            budget=budget,
            dates=dates,
            locations=locations,
            quantities=quantities,
            user_constraints=user_constraints,
            missing_information=missing_info,
            requires_clarification=requires_clarification,
            clarification_question=clarification_question,
        )
