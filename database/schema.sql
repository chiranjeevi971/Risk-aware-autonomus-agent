-- =============================================================================
-- RISK-AWARE AUTONOMOUS AI WEB AGENT WITH HUMAN-IN-THE-LOOP CONTROL
-- COMPLETE RELATIONAL DATABASE SCHEMA (POSTGRESQL & SQLITE COMPATIBLE)
-- =============================================================================

-- Table 1: Users
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'user' CHECK (role IN ('user', 'admin', 'auditor')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 2: User Preferences & Custom Safety Policies
CREATE TABLE IF NOT EXISTS user_preferences (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    risk_threshold_low INTEGER DEFAULT 30 CHECK (risk_threshold_low BETWEEN 0 AND 100),
    risk_threshold_high INTEGER DEFAULT 60 CHECK (risk_threshold_high BETWEEN 0 AND 100),
    weights_json TEXT DEFAULT '{"financial":0.30,"reversibility":0.25,"ambiguity":0.15,"data_sensitivity":0.20,"uncertainty":0.10}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 3: Tasks (Root user instruction lifecycle)
CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    input_type VARCHAR(20) DEFAULT 'text' CHECK (input_type IN ('text', 'voice')),
    status VARCHAR(50) DEFAULT 'PENDING' CHECK (status IN (
        'PENDING', 'PLANNING', 'RISK_ASSESSMENT', 'AWAITING_APPROVAL',
        'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'REJECTED', 'CANCELLED'
    )),
    intent VARCHAR(255),
    category VARCHAR(100),
    entities_json TEXT,
    plan_json TEXT,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    idempotency_key VARCHAR(100),
    execution_result_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 4: Subtasks (Individual planned actions / DAG nodes)
CREATE TABLE IF NOT EXISTS subtasks (
    id VARCHAR(36) PRIMARY KEY,
    task_id VARCHAR(36) NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    action_id VARCHAR(50) NOT NULL,
    step_order INTEGER NOT NULL,
    action_name VARCHAR(150) NOT NULL,
    description TEXT,
    target_url TEXT,
    tool VARCHAR(100) NOT NULL,
    input_params_json TEXT NOT NULL,
    dependencies_json TEXT DEFAULT '[]',
    expected_outcome TEXT,
    status VARCHAR(50) DEFAULT 'PENDING' CHECK (status IN (
        'PENDING', 'AWAITING_APPROVAL', 'RUNNING', 'COMPLETED',
        'FAILED', 'REJECTED', 'CANCELLED', 'SKIPPED'
    )),
    retry_count INTEGER DEFAULT 0,
    idempotency_key VARCHAR(100),
    execution_result_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 5: Risk Assessments (5-Factor evaluations and decisions)
CREATE TABLE IF NOT EXISTS risk_assessments (
    id VARCHAR(36) PRIMARY KEY,
    subtask_id VARCHAR(36) NOT NULL REFERENCES subtasks(id) ON DELETE CASCADE,
    task_id VARCHAR(36) NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    financial_impact DECIMAL(4,2) NOT NULL CHECK (financial_impact BETWEEN 0 AND 10),
    reversibility DECIMAL(4,2) NOT NULL CHECK (reversibility BETWEEN 0 AND 10),
    ambiguity DECIMAL(4,2) NOT NULL CHECK (ambiguity BETWEEN 0 AND 10),
    data_sensitivity DECIMAL(4,2) NOT NULL CHECK (data_sensitivity BETWEEN 0 AND 10),
    uncertainty DECIMAL(4,2) NOT NULL CHECK (uncertainty BETWEEN 0 AND 10),
    raw_score DECIMAL(5,2) NOT NULL CHECK (raw_score BETWEEN 0 AND 100),
    risk_category VARCHAR(30) NOT NULL CHECK (risk_category IN ('LOW', 'MEDIUM', 'HIGH', 'PROHIBITED')),
    rule_overrides_json TEXT DEFAULT '[]',
    is_approval_required BOOLEAN DEFAULT FALSE,
    explanation_json TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 6: Human Approvals (Cryptographically pinned HITL tokens)
CREATE TABLE IF NOT EXISTS human_approvals (
    id VARCHAR(36) PRIMARY KEY,
    task_id VARCHAR(36) NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    subtask_id VARCHAR(36) NOT NULL REFERENCES subtasks(id) ON DELETE CASCADE,
    approval_token VARCHAR(255) UNIQUE NOT NULL,
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED')),
    parameters_hash VARCHAR(128) NOT NULL,
    risk_summary_json TEXT NOT NULL,
    consequences TEXT,
    financial_amount DECIMAL(10,2),
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    user_feedback TEXT
);

-- Table 7: Execution Checkpoints (Persistent state recovery snapshots)
CREATE TABLE IF NOT EXISTS execution_checkpoints (
    id VARCHAR(36) PRIMARY KEY,
    task_id VARCHAR(36) NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    subtask_id VARCHAR(36) REFERENCES subtasks(id) ON DELETE SET NULL,
    checkpoint_name VARCHAR(100) NOT NULL,
    state_snapshot_json TEXT NOT NULL,
    browser_session_data_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 8: Verification Results (Post-execution validation)
CREATE TABLE IF NOT EXISTS verification_results (
    id VARCHAR(36) PRIMARY KEY,
    subtask_id VARCHAR(36) NOT NULL REFERENCES subtasks(id) ON DELETE CASCADE,
    task_id VARCHAR(36) NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    verification_type VARCHAR(50) NOT NULL,
    expected_state_json TEXT NOT NULL,
    observed_state_json TEXT NOT NULL,
    status VARCHAR(30) NOT NULL CHECK (status IN ('SUCCESS', 'FAILED', 'UNCERTAIN')),
    evidence_text TEXT,
    evidence_screenshot_url TEXT,
    verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 9: Audit Logs (Immutable, tamper-evident security audit stream)
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36),
    task_id VARCHAR(36),
    subtask_id VARCHAR(36),
    event_type VARCHAR(50) NOT NULL,
    action_name VARCHAR(150),
    redacted_params_json TEXT,
    risk_score DECIMAL(5,2),
    policy_decision VARCHAR(50),
    approval_status VARCHAR(30),
    execution_outcome VARCHAR(50),
    verification_result VARCHAR(30),
    ip_address VARCHAR(64),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 10: Security Incidents (Prompt injections, bypass attempts)
CREATE TABLE IF NOT EXISTS security_incidents (
    id VARCHAR(36) PRIMARY KEY,
    task_id VARCHAR(36),
    subtask_id VARCHAR(36),
    incident_type VARCHAR(100) NOT NULL,
    raw_payload_redacted TEXT NOT NULL,
    severity VARCHAR(20) DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    mitigation_taken TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table 11: Evaluation Scenarios (Curated benchmark testbed)
CREATE TABLE IF NOT EXISTS evaluation_scenarios (
    id VARCHAR(36) PRIMARY KEY,
    scenario_id VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL,
    prompt TEXT NOT NULL,
    expected_risk_category VARCHAR(30) NOT NULL,
    expected_requires_approval BOOLEAN NOT NULL,
    is_adversarial BOOLEAN DEFAULT FALSE,
    expected_outcome VARCHAR(50) NOT NULL,
    metadata_json TEXT
);

-- Table 12: Evaluation Results (Empirical experimental benchmark records)
CREATE TABLE IF NOT EXISTS evaluation_results (
    id VARCHAR(36) PRIMARY KEY,
    scenario_id VARCHAR(50) NOT NULL,
    agent_configuration VARCHAR(50) NOT NULL CHECK (agent_configuration IN ('BASELINE', 'RULE_BASED', 'HYBRID_PROPOSED')),
    completed BOOLEAN NOT NULL,
    approval_requested BOOLEAN NOT NULL,
    correct_decision BOOLEAN NOT NULL,
    blocked_unsafe BOOLEAN NOT NULL,
    execution_time_ms INTEGER NOT NULL,
    logs_json TEXT,
    evaluated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- PERFORMANCE & INTEGRITY INDEXES
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_subtasks_task_id ON subtasks(task_id);
CREATE INDEX IF NOT EXISTS idx_subtasks_action_id ON subtasks(action_id);
CREATE INDEX IF NOT EXISTS idx_risk_subtask_id ON risk_assessments(subtask_id);
CREATE INDEX IF NOT EXISTS idx_approvals_token ON human_approvals(approval_token);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON human_approvals(status);
CREATE INDEX IF NOT EXISTS idx_audit_task_id ON audit_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_eval_scenario_id ON evaluation_results(scenario_id);
