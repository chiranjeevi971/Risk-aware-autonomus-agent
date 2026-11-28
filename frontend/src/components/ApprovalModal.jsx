import React, { useState } from 'react';
import RiskGauge from './RiskGauge';
import { 
  ShieldAlert, 
  ShieldCheck, 
  XCircle, 
  AlertTriangle, 
  ExternalLink, 
  Lock, 
  DollarSign, 
  Database, 
  Clock 
} from 'lucide-react';

export default function ApprovalModal({ approval, onDecision, isProcessing }) {
  const [feedback, setFeedback] = useState('');

  if (!approval) return null;

  const handleDecision = (decision) => {
    onDecision({
      approvalId: approval.approvalId || approval.id,
      decision,
      approvalToken: approval.approvalToken || approval.approval_token,
      userFeedback: feedback,
    });
  };

  const amount = approval.financialAmount || approval.financial_amount;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
      <div className="bg-slate-900 border border-slate-700 max-w-2xl w-full rounded-2xl shadow-2xl overflow-hidden my-8">
        {/* Top Header */}
        <div className="p-6 bg-gradient-to-r from-rose-950/60 via-slate-900 to-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-100">Human-in-the-Loop Approval Required</h3>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 font-bold">
                  Gatekeeper Active
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                The agent has proposed a high-risk operation and paused autonomous execution.
              </p>
            </div>
          </div>

          <div className="text-right text-xs font-mono text-slate-400">
            <div>Expires in: <span className="text-amber-400 font-bold">15m</span></div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Action Details Card */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div>
                <span className="text-xs font-mono text-indigo-400 uppercase font-semibold">
                  Action ID: {approval.subtaskId || approval.subtask_id}
                </span>
                <h4 className="text-base font-bold text-slate-100">
                  {approval.actionName || approval.action_name}
                </h4>
              </div>

              {amount && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono font-bold text-sm">
                  <DollarSign className="w-4 h-4" />
                  <span>Amount: ₹{Number(amount).toLocaleString()}</span>
                </div>
              )}
            </div>

            <p className="text-sm text-slate-300">
              {approval.description}
            </p>

            <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
              <span>Target Application:</span>
              <span className="font-semibold text-slate-200">{approval.targetApp || 'Target Web App'}</span>
              <a
                href={approval.targetUrl || approval.target_url}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 hover:underline flex items-center gap-1"
              >
                <span>{approval.targetUrl || approval.target_url}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Risk Gauge Visualizer */}
          <RiskGauge
            score={approval.riskScore || (approval.riskSummary?.raw_score ?? 65)}
            category={approval.riskCategory || (approval.riskSummary?.risk_category ?? 'HIGH')}
            factors={approval.factors || (approval.riskSummary?.factors ?? {})}
            ruleOverrides={approval.ruleOverrides || (approval.riskSummary?.rule_overrides ?? [])}
          />

          {/* Expected Consequences */}
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3.5 text-xs text-amber-300 space-y-1">
            <div className="font-semibold uppercase tracking-wider flex items-center gap-1.5 text-amber-400">
              <AlertTriangle className="w-4 h-4" />
              <span>Expected Consequences if Authorized:</span>
            </div>
            <p className="text-slate-300">
              {approval.consequences || 'Will commit external state changes.'}
            </p>
          </div>

          {/* Input Parameters / Data to Submit */}
          {approval.inputParams && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono">
              <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1 flex items-center gap-1">
                <Database className="w-3 h-3 text-indigo-400" />
                <span>Exact Parameters Bound to Cryptographic Token:</span>
              </div>
              <pre className="text-indigo-300 max-h-24 overflow-y-auto">
                {JSON.stringify(approval.inputParams, null, 2)}
              </pre>
            </div>
          )}

          {/* Cryptographic Hash Badge (TOCTOU Defense) */}
          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
            <Lock className="w-3 h-3 text-emerald-400" />
            <span>SHA-256 Parameter Hash:</span>
            <span className="text-slate-400 truncate">{approval.parametersHash || approval.parameters_hash}</span>
          </div>

          {/* Operator Feedback / Comments */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
              Operator Notes / Rejection Reason (Optional):
            </label>
            <input
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="e.g. Authorized special pricing / Denied due to price discrepancy"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Modal Actions */}
        <div className="p-6 bg-slate-950/80 border-t border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => handleDecision('REJECTED')}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 font-semibold text-sm transition disabled:opacity-40"
          >
            <XCircle className="w-4 h-4" />
            <span>Reject Action</span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => handleDecision('APPROVED')}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition shadow-lg shadow-emerald-600/20 disabled:opacity-40"
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Authorize & Execute</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
