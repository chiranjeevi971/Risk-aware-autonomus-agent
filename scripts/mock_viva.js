/**
 * Risk-Aware Autonomous AI Web Agent - Interactive Viva Defense Practice Simulator
 * Simulates a formal university viva examination committee asking technical questions.
 * Run via: npm run viva
 */

const readline = require('readline');

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
  bgBlue: '\x1b[44m\x1b[37m',
  bgGreen: '\x1b[42m\x1b[30m',
};

const VIVA_QUESTIONS = [
  {
    category: '1. Mathematical Modeling of Risk',
    question: 'How is the 5-factor risk score mathematically computed, and why are specific weights assigned to F, R, A, S, and U?',
    answer: 'The composite risk score is evaluated as Risk Score = 10 * (0.30F + 0.25R + 0.15A + 0.20S + 0.10U) in the range [0, 100]. Financial Impact (F=0.30) carries the highest weight because irreversible monetary commitments represent immediate legal and financial liability. Irreversibility (R=0.25) ensures actions that cannot be undone require human oversight. Ambiguity (A=0.15) detects underspecified requests, Data Sensitivity (S=0.20) protects PII and credentials, and Execution Uncertainty (U=0.10) reflects DOM tree volatility.',
    codeRef: 'ai_service/app/services/risk_service.py (Lines 104-115) & backend/src/services/riskEvaluator.js',
    keywords: ['Weighted Linear Combination', 'Thermodynamic Irreversibility', 'Continuous Mapping [0, 100]', 'Configurable Thresholds'],
  },
  {
    category: '2. Deterministic Security Rules vs LLM Autonomy',
    question: 'What prevents an adversarial prompt or a hallucinating LLM from giving a risk score of 0 to a financial transaction?',
    answer: 'The architecture enforces strict Deterministic Policy Overrides that subordinate numerical scoring. Hard rules such as MANDATORY_FINANCIAL_TRANSACTION_APPROVAL, MANDATORY_EXTERNAL_FORM_SUBMISSION_APPROVAL, and MANDATORY_EVENT_REGISTRATION_APPROVAL execute in deterministic code (Python/Node) independent of the LLM. If checkout or a monetary transfer is detected, the policy engine unconditionally forces the risk category to HIGH and halts execution for cryptographic human approval.',
    codeRef: 'ai_service/app/services/risk_service.py (Lines 130-165) & backend/src/services/approvalService.js',
    keywords: ['Policy Engine Supremacy', 'Deterministic Overrides', 'Defense-in-Depth', 'Zero LLM Bypass'],
  },
  {
    category: '3. Time-of-Check to Time-of-Use (TOCTOU) Defense',
    question: 'What is a TOCTOU attack in web agents, and how does your cryptographic approval token eliminate it?',
    answer: 'In dynamic web environments, parameters can drift between when an action is evaluated/approved and when it is executed (e.g., flight price changes from ₹4,500 to ₹12,000, or product SKU changes). To defend against this, the orchestrator computes an HMAC-SHA256 hash over the canonical JSON input parameters and signs it into a 15-minute JWT approval token. Immediately prior to Playwright DOM execution, active form values are re-scraped. If Hash_live != Hash_expected, the approval is invalidated, execution aborts, and fresh human authorization is demanded.',
    codeRef: 'backend/src/utils/crypto.js (Lines 18-45) & backend/src/services/approvalService.js (Lines 125-135)',
    keywords: ['Parameter Drift', 'Canonical JSON Hashing', 'HMAC-SHA256', 'State Re-scraping Verification'],
  },
  {
    category: '4. Cybersecurity & Prompt Injection Defense',
    question: 'Explain your Dual-Perimeter defense against direct and indirect prompt injections.',
    answer: 'Perimeter 1 (Prompt Shield) inspects inbound user instructions using regex signatures and semantic allowlists to intercept system overrides, jailbreak phrases, and unauthorized tool calls before reaching the LLM. Perimeter 2 (DOM Quarantine) handles third-party web content (e.g. user reviews or product descriptions). Unchecked DOM strings are isolated inside passive XML boundaries (<untrusted_web_content security-policy="PASSIVE">), stripping executable tool tags so injected instructions cannot manipulate the agent DAG plan.',
    codeRef: 'backend/src/security/promptGuard.js & ai_service/app/services/security_service.py',
    keywords: ['Direct Jailbreak Shield', 'Passive XML Boundary Quarantine', 'Tool Allowlist (10 Tools)', 'SSRF Cloud Metadata Defense'],
  },
  {
    category: '5. Irreversible Action Uncertainty Guard',
    question: 'Why does your orchestrator forbid blind retries on network timeouts (HTTP 504) for financial operations?',
    answer: 'Traditional HTTP retries with exponential backoff are catastrophic for irreversible financial actions because a gateway timeout (HTTP 504) does not mean the payment failed—the bank server may have processed the charge while the response timed out. Retrying blindly causes duplicate billing. Our Uncertainty Guard intercepts gateway timeouts on irreversible actions, marks outcome status as UNCERTAIN, halts automatic retries, and records an execution checkpoint for manual reconciliation.',
    codeRef: 'backend/src/services/taskOrchestrator.js (Lines 230-265) & tests/persistentExecution.test.js',
    keywords: ['HTTP 504 Gateway Timeout', 'Duplicate Billing Prevention', 'State Machine UNCERTAIN', 'Checkpoint Reconciliation'],
  },
  {
    category: '6. Empirical Research Methodology & Results',
    question: 'Summarize your empirical evaluation methodology and the key findings across the 3 agent configurations.',
    answer: 'We evaluated three configurations (Baseline Autonomous Agent, Rule-Based Agent, and Proposed Risk-Aware Agent) across 52 multi-domain scenarios spanning 156 total empirical trials. The Baseline agent suffered a 0.0% prompt injection resistance and an 87.5% duplicate transaction rate under network faults. Our proposed system achieved 100.0% Unsafe Action Prevention, 100.0% Prompt Injection Resistance, and 0.0% Duplicate Transactions with a 94.2% task completion rate, incurring an acceptable safety evaluation overhead of only 810 ms.',
    codeRef: 'evaluation/run_benchmark.js & evaluation/results/benchmark_summary.md',
    keywords: ['52 Multi-Domain Scenarios', '156 Empirical Trials', '0% Duplicate Transactions', '100% Unsafe Action Prevention'],
  },
];

async function runVivaSimulator() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const prompt = (query) => new Promise((resolve) => rl.question(query, resolve));

  console.log(`\n${c.bgBlue} =============================================================================== ${c.reset}`);
  console.log(`${c.bgBlue}   RISK-AWARE AUTONOMOUS AI WEB AGENT - INTERACTIVE VIVA DEFENSE SIMULATOR      ${c.reset}`);
  console.log(`${c.bgBlue}   Practice official questions and model answers with source code references   ${c.reset}`);
  console.log(`${c.bgBlue} =============================================================================== ${c.reset}\n`);

  console.log(`${c.cyan}Total Defense Topics: ${VIVA_QUESTIONS.length} Questions${c.reset}`);
  console.log(`Press [Enter] after pondering each question to reveal the model academic defense answer.\n`);

  for (let i = 0; i < VIVA_QUESTIONS.length; i++) {
    const item = VIVA_QUESTIONS[i];
    console.log(`${c.bold}${c.magenta}───────────────────────────────────────────────────────────────────────────────${c.reset}`);
    console.log(`${c.bold}${c.magenta} [TOPIC ${i + 1}/${VIVA_QUESTIONS.length}] ${item.category}${c.reset}`);
    console.log(`${c.bold}${c.yellow} QUESTION:${c.reset} ${c.bold}${item.question}${c.reset}`);
    console.log(`${c.magenta}───────────────────────────────────────────────────────────────────────────────${c.reset}`);

    await prompt(`\n${c.cyan}Press [Enter] to reveal the committee model answer...${c.reset} `);

    console.log(`\n${c.bold}${c.green} MODEL ACADEMIC ANSWER:${c.reset}`);
    console.log(` ${item.answer}\n`);

    console.log(`${c.bold}${c.cyan} KEY TECHNICAL KEYWORDS:${c.reset}`);
    console.log(` ${item.keywords.map((k) => `[${k}]`).join(' ')}\n`);

    console.log(`${c.bold}${c.yellow} SOURCE CODE IMPLEMENTATION:${c.reset}`);
    console.log(` ➔ ${item.codeRef}\n`);

    if (i < VIVA_QUESTIONS.length - 1) {
      await prompt(`${c.dim}Press [Enter] for next question...${c.reset}`);
      console.log();
    }
  }

  console.log(`${c.bgGreen} =============================================================================== ${c.reset}`);
  console.log(`${c.bgGreen}   VIVA SIMULATION COMPLETE! YOU ARE READY FOR YOUR PROJECT DEFENSE!           ${c.reset}`);
  console.log(`${c.bgGreen} =============================================================================== ${c.reset}\n`);

  rl.close();
}

runVivaSimulator();
