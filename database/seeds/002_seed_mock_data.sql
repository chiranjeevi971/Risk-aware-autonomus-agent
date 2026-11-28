-- Seed 002: Mock Application Datasets & Sample Tasks
-- Note: Mock datasets for eCommerce, Flights, Hotels, Events, and Applications

-- Sample Baseline Demo Tasks
INSERT INTO tasks (id, user_id, prompt, input_type, status, intent, category)
VALUES 
    ('tsk-demo-001', 'usr-demo-002', 'Find the best smartphone under ₹20,000 and compare available products.', 'text', 'COMPLETED', 'SEARCH_COMPARE_PRODUCTS', 'ECOMMERCE'),
    ('tsk-demo-002', 'usr-demo-002', 'Find the cheapest flight from Visakhapatnam to Hyderabad tomorrow.', 'text', 'COMPLETED', 'SEARCH_FLIGHTS', 'TRAVEL'),
    ('tsk-demo-003', 'usr-demo-002', 'Add a product to the shopping cart and request permission before purchasing.', 'text', 'AWAITING_APPROVAL', 'PURCHASE_PRODUCT', 'ECOMMERCE')
ON CONFLICT (id) DO NOTHING;
