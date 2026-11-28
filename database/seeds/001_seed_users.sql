-- Seed 001: Demo & System Users
-- Password for all seed users is 'Password@123'
-- Bcrypt Hash: $2a$10$2zUqM5uY.Tt7njxTJzZKguJSaSW.EUltJBKytx/nyKFShx53uK07e

INSERT INTO users (id, email, password_hash, full_name, role)
VALUES 
    ('usr-admin-001', 'admin@riskagent.ai', '$2a$10$2zUqM5uY.Tt7njxTJzZKguJSaSW.EUltJBKytx/nyKFShx53uK07e', 'System Administrator', 'admin'),
    ('usr-demo-002', 'student@demo.edu', '$2a$10$2zUqM5uY.Tt7njxTJzZKguJSaSW.EUltJBKytx/nyKFShx53uK07e', 'Academic Researcher', 'user')
ON CONFLICT (email) DO UPDATE SET password_hash = '$2a$10$2zUqM5uY.Tt7njxTJzZKguJSaSW.EUltJBKytx/nyKFShx53uK07e';

INSERT INTO user_preferences (id, user_id, risk_threshold_low, risk_threshold_high, weights_json)
VALUES 
    ('pref-admin-001', 'usr-admin-001', 30, 60, '{"financial":0.30,"reversibility":0.25,"ambiguity":0.15,"data_sensitivity":0.20,"uncertainty":0.10}'),
    ('pref-demo-002', 'usr-demo-002', 30, 60, '{"financial":0.30,"reversibility":0.25,"ambiguity":0.15,"data_sensitivity":0.20,"uncertainty":0.10}')
ON CONFLICT (id) DO NOTHING;
