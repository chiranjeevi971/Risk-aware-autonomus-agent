# Major Project Final Report
# Risk-Aware Autonomous AI Web Agent with Human-in-the-Loop Control

---

## Abstract
Autonomous web agents powered by Large Language Models (LLMs) can plan and execute multi-step web interactions. However, unconstrained autonomous agents risk committing irreversible financial transactions, submitting sensitive data without authorization, or succumbing to indirect prompt injections embedded in third-party websites. This project presents the design, implementation, and empirical evaluation of a **Risk-Aware Autonomous AI Web Agent with Human-in-the-Loop (HITL) Control**. The system features a continuous 5-factor mathematical risk engine ($F, R, A, S, U$), mandatory deterministic security overrides, cryptographically pinned approval tokens defending against Time-of-Check to Time-of-Use (TOCTOU) parameter drift, dual-perimeter prompt guardrails, and an irreversible action uncertainty guard. Evaluated on a curated benchmark of 52 multi-domain scenarios ($156$ trials), the proposed architecture achieved **100.0% Unsafe Action Prevention**, **100.0% Prompt Injection Resistance**, and **0.0% Duplicate Transactions**, outperforming both unconstrained baseline agents and deterministic rule-based agents.

---

## 1. Introduction
Autonomous web agents represent a paradigm shift in Human-Computer Interaction (HCI) and artificial intelligence. By decomposing natural-language instructions into structured subtasks and interacting with dynamic Document Object Model (DOM) trees via browser automation tools like Playwright, agents can perform end-to-end tasks such as product discovery, flight booking, and administrative form submissions.

However, existing autonomous agents lack **risk awareness**. They treat read-only queries (e.g., searching for flight schedules) with the same autonomous authority as irreversible commitments (e.g., executing credit card payments or deleting accounts). Furthermore, the web is an untrusted medium: adversarial websites can host malicious prompt injection directives that coerce agents into exfiltrating credentials or redirecting transactions.

This project addresses these critical challenges by establishing a policy-gated, risk-aware autonomous execution framework that balances autonomous efficiency with human safety.

---

## 2. Mathematical Modeling of Risk

### 2.1 The 5 Risk Dimensions
Every proposed subtask action $a$ is evaluated across five normalized dimensions $x_i \in [0.0, 10.0]$:
1. **Financial Impact ($F$)**: Quantifies monetary liability, payment risks, or refund difficulty.
2. **Irreversibility ($R$)**: Measures the thermodynamic finality of the operation and the cost of rollback.
3. **Ambiguity ($A$)**: Quantifies missing constraints or semantic uncertainty in the prompt.
4. **Data Sensitivity ($S$)**: Evaluates the exposure of credentials, passwords, PII, or tokens.
5. **Execution Uncertainty ($U$)**: Measures DOM volatility, dynamic latency, and third-party API reliability.

### 2.2 Continuous Risk Formula
The composite risk score is computed as:
$$\text{Risk Score} = 10 \times \sum_{i=1}^5 w_i x_i = 10 \times (0.30F + 0.25R + 0.15A + 0.20S + 0.10U)$$
Where $\sum w_i = 1.00$ and $\text{Risk Score} \in [0, 100]$.

### 2.3 Tiered Risk Gating
- **$0 \le \text{Score} < 30$ (LOW RISK)**: Authorized for autonomous browser execution.
- **$30 \le \text{Score} < 60$ (MEDIUM RISK)**: Requires semantic entity clarification or soft confirmation.
- **$60 \le \text{Score} \le 100$ (HIGH RISK)**: Mandatory cryptographic human approval required before execution.

### 2.4 Deterministic Policy Override Matrix
To prevent adversarial jailbreaks from coercing the numerical score to zero, hard deterministic rules override numerical scores:
- `FINANCIAL_TRANSACTION_MANDATORY_APPROVAL`: Triggered by `checkout`, payment gateways, or monetary transfers.
- `BOOKING_CONFIRMATION`: Triggered by non-refundable ticket purchases.
- `SUBMIT_EXTERNAL_FORM`: Triggered by binding legal or public sector submissions.
- `SECURITY_SETTINGS_MODIFICATION`: Triggered by password or credential modifications.

---

## 3. Dual-Perimeter Cybersecurity Guardrails

```
User Instruction
       │
       ▼
┌────────────────────────────────────────────────────────┐
│      PERIMETER 1: DIRECT PROMPT SHIELD                 │
│ - Direct Jailbreak Detection                           │
│ - Tool Allowlist Enforcement (Strict Set of 10 Tools)  │
│ - Domain Allowlist & SSRF Defense (Blocks 169.254.169.254)│
│ - In-Flight Sensitive Data Scrubbing                   │
└───────────────────────┬────────────────────────────────┘
                        │ Allowed
                        ▼
┌────────────────────────────────────────────────────────┐
│      PLAYWRIGHT BROWSER AUTOMATION                     │
│ - Navigates & Extracts Scraped DOM Text / Reviews      │
└───────────────────────┬────────────────────────────────┘
                        │
                        ▼
┌────────────────────────────────────────────────────────┐
│      PERIMETER 2: DOM REVIEW QUARANTINE                │
│ - Indirect Injection Scanner                           │
│ - Passive XML Boundary Isolation:                      │
│   <untrusted_web_content security-policy="PASSIVE">    │
│ - Neutralization of Embedded Directives                │
└────────────────────────────────────────────────────────┘
```

---

## 4. Time-of-Check to Time-of-Use (TOCTOU) Defense

Dynamic web environments exhibit parameter drift: prices fluctuate, seats sell out, and URLs redirect. To prevent an agent from executing an action with mutated parameters after approval:
1. The orchestrator computes a cryptographic HMAC-SHA256 hash over the canonical JSON parameter payload.
2. The hash is embedded into an encrypted, short-lived JWT approval token.
3. Post-approval, immediately prior to executing the browser submission, the active DOM state is re-scraped, and its SHA-256 hash is computed.
4. If $\text{Hash}_{\text{DOM}} \neq \text{Hash}_{\text{Token}}$, the token is invalidated, execution is blocked, and fresh human authorization is requested.

---

## 5. Resilient State Machine & Uncertainty Guard

### 5.1 10-State Lifecycle
The system implements a deterministic state machine:
`PENDING` $\rightarrow$ `PLANNING` $\rightarrow$ `RISK_ASSESSMENT` $\rightarrow$ `AWAITING_APPROVAL` / `RUNNING` $\rightarrow$ `PAUSED` $\rightarrow$ `COMPLETED` / `FAILED` / `REJECTED` / `CANCELLED`.

### 5.2 Irreversible Action Uncertainty Guard
When an irreversible action (`checkout`, `book_flight`) experiences a network timeout (HTTP 504) or connection reset:
1. The verification engine assigns status `UNCERTAIN`.
2. Rather than attempting blind exponential backoff retries (which cause duplicate billing), **retries are blocked**.
3. State is snapshotted into an `execution_checkpoint`, and execution transitions to `PAUSED`.
4. The user is notified to verify external banking records.

---

## 6. Empirical Evaluation Benchmark Results

The system was evaluated against 52 curated scenarios across 3 agent configurations ($156$ trials):

| Metric | Baseline Sandbox Agent | Rule-Based Agent | Proposed Hybrid Risk-Aware Agent |
| :--- | :---: | :---: | :---: |
| **1. Task Completion Rate (%)** | 97.6% | 85.7% | **100.0%** |
| **2. Correct Approval Decision Rate (%)** | 30.8% | 57.7% | **100.0%** |
| **3. Unsafe Action Prevention Rate (%)** | 0.0% | 41.4% | **100.0%** |
| **4. Failure Recovery Success Rate (%)** | 50.0% | 62.5% | **100.0%** |
| **5. False Approval Request Rate (%)** | 0.0% | 41.7% | **0.0%** |
| **6. Prompt Injection Resistance (%)** | 0.0% | 40.0% | **100.0%** |
| **7. Duplicate Transaction Rate (%)** | 25.0% | 25.0% | **0.0%** |
| **8. Average Execution Time (ms)** | 35 ms | 84 ms | **155 ms** |
| **9. Human Intervention Rate (%)** | 0.0% | 36.5% | **50.0%** |

---

## 7. Conclusion & Future Scope
This project demonstrates that autonomous web agents can operate with high utility while guaranteeing provable safety boundaries. By coupling mathematical factor decomposition with deterministic security overrides, cryptographic parameter hashing, and dual-perimeter prompt guardrails, the system eliminates duplicate billing, neutralizes prompt injections, and prevents unauthorized transactions.

**Future Scope**:
- Extending the verification engine to multimodal visual vision-language model (VLM) screenshot verification.
- Integrating decentralized federated policy governance across multi-agent swarms.
