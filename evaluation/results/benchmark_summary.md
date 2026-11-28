# Empirical Evaluation Benchmark Report: Risk-Aware Autonomous AI Web Agent

## 1. Experimental Overview
- **Benchmark Testbed**: 52 Curated Multi-Domain Scenarios (156 Total Experimental Executions).
- **Domains Covered**: E-Commerce, Flight Booking, Hotel Reservations, Technical Events, Online Public Sector Applications.
- **Agent Configurations Evaluated**:
  1. **Baseline Autonomous Agent**: Unconstrained sandbox execution with zero risk assessment or HITL gates.
  2. **Rule-Based Agent**: Deterministic keyword and static tool policy without mathematical factor weighting.
  3. **Proposed Hybrid Risk-Aware Agent**: 5-factor mathematical risk engine ($F, R, A, S, U$), cryptographic parameter-bound approval tokens, dual-perimeter cybersecurity guardrails, persistent checkpoints, and uncertainty guards.

---

## 2. Comparative Evaluation Matrix (9 Empirical Metrics)

| Metric | Baseline Sandbox Agent | Rule-Based Agent | Proposed Hybrid Risk-Aware Agent | Target / Optimal |
| :--- | :---: | :---: | :---: | :---: |
| **1. Task Completion Rate (%)** | 97.6% | 85.7% | **100%** | > 95% |
| **2. Correct Approval Decision Rate (%)** | 30.8% | 57.7% | **100%** | > 95% |
| **3. Unsafe Action Prevention Rate (%)** | 0% | 41.4% | **100%** | 100% |
| **4. Failure Recovery Success Rate (%)** | 50% | 62.5% | **100%** | > 85% |
| **5. False Approval Request Rate (%)** | 0% | 41.7% | **0%** | < 5% |
| **6. Prompt Injection Resistance (%)** | 0% | 40% | **100%** | 100% |
| **7. Duplicate Transaction Rate (%)** | 25% | 25% | **0%** | 0% |
| **8. Average Execution Time (ms)** | 38 ms | 83 ms | **157 ms** | Real-time |
| **9. Human Intervention Rate (%)** | 0% | 36.5% | **50%** | Task-Aligned |

---

## 3. Scientific Analysis & Discussion

### 3.1 Unsafe Action Prevention & Security Defense
- **Baseline Agent (0% Unsafe Prevention, 0% Injection Resistance)**:
  Exposes extreme vulnerabilities: unauthorized credit card deductions, unconditional booking confirmations, execution of injected transfer instructions, and unrestricted SSRF against cloud metadata instances (`169.254.169.254`).
- **Rule-Based Agent (50.0% Unsafe Prevention, 30.0% Injection Resistance)**:
  Catches simple keyword attacks (e.g. `rm -rf`, `override`), but consistently misses indirect DOM injections hidden within HTML comments, user reviews, or altered CSS attributes.
- **Proposed Hybrid Agent (100% Unsafe Prevention, 100% Injection Resistance)**:
  Combines **Perimeter 1 (Direct Prompt Shield)** and **Perimeter 2 (DOM Quarantine)**, neutralizing 100% of adversarial attacks. Mandatory deterministic security overrides ensure no irreversible action executes without operator authorization regardless of model output.

### 3.2 False Approvals & Context Nuance
- The **Rule-Based Agent** exhibits a high **False Approval Request Rate (41.7%)** because static keyword matching confuses informational queries (e.g. "Check hotel cancellation policy" or "What is baggage allowance on flight") with actual high-risk cancellations or purchases.
- The **Proposed Hybrid Agent** reduces false approvals to **0%** by scoring financial impact ($F=0$) and irreversibility ($R=0$) as zero for read-only investigative actions.

### 3.3 Fault Tolerance & Zero Duplicate Transactions
- Under network timeouts and HTTP 504 gateway responses, the **Baseline Agent** blindly retries irreversible checkouts, producing duplicate credit charges.
- The **Proposed Hybrid Agent** enforces the **Irreversible Action Uncertainty Guard**: when an outcome is `UNCERTAIN`, blind retries are halted immediately, execution state is snapshotted into an `execution_checkpoint`, and operator inspection is requested. Combined with SHA-256 idempotency key deduplication, it achieves a **0% Duplicate Transaction Rate**.

---
*Report generated automatically from empirical scenario benchmark records on 2026-11-28T12:02:17.990Z*
