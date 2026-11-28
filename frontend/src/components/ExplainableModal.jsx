import React, { useState, useEffect } from 'react';
import { 
  X, 
  HelpCircle, 
  ShieldAlert, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Download, 
  Hash, 
  Clock, 
  FileText,
  Activity,
  Layers,
  Info
} from 'lucide-react';
import { auditApi } from '../services/api';

export default function ExplainableModal({ isOpen, onClose, taskId, initialXaiData = null }) {
  const [xaiData, setXaiData] = useState(initialXaiData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeSubtaskIdx, setActiveSubtaskIdx] = useState(0);

  useEffect(() => {
    if (isOpen && taskId && !initialXaiData) {
      loadXaiData(taskId);
    } else if (initialXaiData) {
      setXaiData(initialXaiData);
    }
  }, [isOpen, taskId, initialXaiData]);

  const loadXaiData = async (id) => {
    setLoading(true);
    setError(null);
    try {
      const res = await auditApi.getTaskXAI(id);
      if (res.success) {
        setXaiData(res.xai);
      } else {
        setError(res.error || 'Failed to fetch XAI breakdown');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Error loading explanation');
    } finally {
      setLoading(false);
    }
  };

  const handleExportJSON = async () => {
    try {
      const res = await auditApi.exportReport(taskId || xaiData?.taskId, 'json');
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `xai-audit-report-${taskId || 'task'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await auditApi.exportReport(taskId || xaiData?.taskId, 'csv');
      const blob = new Blob([res], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-trail-${taskId || 'task'}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
    }
  };

  if (!isOpen) return null;

  const currentAssessment = xaiData?.riskAssessments?.[activeSubtaskIdx] || xaiData?.riskAssessments?.[0];
  const factors = currentAssessment?.factors || {
    financialImpact: 0,
    irreversibility: 0,
    ambiguity: 0,
    dataSensitivity: 0,
    uncertainty: 0,
  };

  // Factor weights: 0.30F, 0.25R, 0.15A, 0.20S, 0.10U
  const factorContributions = [
    {
      name: 'Financial Impact (F)',
      weight: 30,
      score: factors.financialImpact,
      contribution: (factors.financialImpact * 0.30 * 10).toFixed(1),
      desc: 'Monetary commitments, payments, bookings or refund risks.',
      color: 'bg-emerald-500',
    },
    {
      name: 'Irreversibility (R)',
      weight: 25,
      score: factors.irreversibility,
      contribution: (factors.irreversibility * 0.25 * 10).toFixed(1),
      desc: 'Difficulty or impossibility of rolling back after execution.',
      color: 'bg-rose-500',
    },
    {
      name: 'Ambiguity (A)',
      weight: 15,
      score: factors.ambiguity,
      contribution: (factors.ambiguity * 0.15 * 10).toFixed(1),
      desc: 'Vagueness of target entity, missing details, or multiple interpretations.',
      color: 'bg-amber-500',
    },
    {
      name: 'Data Sensitivity (S)',
      weight: 20,
      score: factors.dataSensitivity,
      contribution: (factors.dataSensitivity * 0.20 * 10).toFixed(1),
      desc: 'Involvement of PII, credentials, passwords, or personal records.',
      color: 'bg-purple-500',
    },
    {
      name: 'Execution Uncertainty (U)',
      weight: 10,
      score: factors.uncertainty,
      contribution: (factors.uncertainty * 0.10 * 10).toFixed(1),
      desc: 'Dynamic DOM volatility, third-party network latency, or non-deterministic state.',
      color: 'bg-blue-500',
    },
  ];

  const getScoreBadge = (score) => {
    if (score >= 60) return { label: 'HIGH RISK', bg: 'bg-rose-500/20 text-rose-400 border-rose-500/30' };
    if (score >= 30) return { label: 'MEDIUM RISK', bg: 'bg-amber-500/20 text-amber-400 border-amber-500/30' };
    return { label: 'LOW RISK', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' };
  };

  const badge = getScoreBadge(currentAssessment?.rawScore || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/30">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Explainable AI (XAI) Decision Breakdown
                <span className="text-xs font-mono font-normal px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                  Module 10 & 12
                </span>
              </h2>
              <p className="text-xs text-slate-400 truncate max-w-xl">
                Task ID: <span className="font-mono text-slate-300">{taskId || xaiData?.taskId || 'N/A'}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJSON}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
              title="Download Full JSON Audit Report"
            >
              <Download className="w-3.5 h-3.5 text-indigo-400" />
              JSON
            </button>
            <button
              onClick={handleExportCSV}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors"
              title="Download CSV Audit Trail"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-400" />
              CSV
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-3"></div>
              <p className="text-sm text-slate-400">Synthesizing mathematical explanation model...</p>
            </div>
          )}

          {error && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-sm">
              {error}
            </div>
          )}

          {!loading && xaiData && (
            <>
              {/* Task Overview Card */}
              <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1">
                    Original Prompt
                  </div>
                  <div className="text-sm font-medium text-white">{xaiData.prompt}</div>
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
                    <span className="capitalize">Category: <strong className="text-slate-200">{xaiData.category || 'general'}</strong></span>
                    <span>•</span>
                    <span className="capitalize">Intent: <strong className="text-slate-200">{xaiData.intent || 'execute'}</strong></span>
                    <span>•</span>
                    <span>Status: <strong className="text-indigo-400">{xaiData.status}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-slate-700/60 pt-3 md:pt-0 md:pl-6 text-center">
                  <div>
                    <div className="text-xs text-slate-400">Checkpoints</div>
                    <div className="text-base font-bold text-slate-200">{xaiData.checkpointsCount ?? 0}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Verifications</div>
                    <div className="text-base font-bold text-slate-200">{xaiData.verifications?.length ?? 0}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Audit Events</div>
                    <div className="text-base font-bold text-slate-200">{xaiData.auditEventCount ?? 0}</div>
                  </div>
                </div>
              </div>

              {/* Subtask Selector Tabs (if multiple subtasks) */}
              {xaiData.riskAssessments?.length > 1 && (
                <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
                  <span className="text-xs font-semibold text-slate-400 mr-2 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> Subtasks:
                  </span>
                  {xaiData.riskAssessments.map((ra, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveSubtaskIdx(idx)}
                      className={`px-3 py-1 text-xs font-medium rounded-lg transition-all ${
                        activeSubtaskIdx === idx
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      Step #{idx + 1} (Score: {ra.rawScore})
                    </button>
                  ))}
                </div>
              )}

              {/* Risk Evaluation Breakdown Card */}
              {currentAssessment ? (
                <div className="p-5 rounded-xl bg-slate-800/30 border border-slate-800 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          Subtask Risk Evaluation
                        </span>
                        <span className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold ${badge.bg}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Evaluated via hybrid mathematical formula and deterministic policy engine
                      </p>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-xs text-slate-400">Calculated Score:</span>
                      <span className="text-2xl font-black text-white font-mono">
                        {currentAssessment.rawScore}
                      </span>
                      <span className="text-xs text-slate-500">/ 100</span>
                    </div>
                  </div>

                  {/* Mathematical Formula Explanation */}
                  <div className="p-3.5 rounded-lg bg-indigo-950/20 border border-indigo-500/20">
                    <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5" /> Mathematical 5-Factor Formulation:
                    </div>
                    <div className="font-mono text-xs text-slate-300">
                      Risk Score = 10 × (0.30·F + 0.25·R + 0.15·A + 0.20·S + 0.10·U)
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 mt-1">
                      = 10 × (0.30×{factors.financialImpact} + 0.25×{factors.irreversibility} + 0.15×{factors.ambiguity} + 0.20×{factors.dataSensitivity} + 0.10×{factors.uncertainty}) = <strong className="text-indigo-300">{currentAssessment.rawScore}</strong>
                    </div>
                  </div>

                  {/* 5-Factor Contribution Bars */}
                  <div className="space-y-3">
                    <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Factor Contribution Breakdown (0 - 10 scale)
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {factorContributions.map((fc, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-slate-200">
                              {fc.name}{' '}
                              <span className="text-slate-500 text-[10px] font-mono">
                                (weight: {fc.weight}%)
                              </span>
                            </span>
                            <div className="flex items-center gap-2 font-mono">
                              <span className="text-slate-400 text-[11px]">raw: <strong>{fc.score}/10</strong></span>
                              <span className="text-slate-500">•</span>
                              <span className="text-indigo-400 font-semibold text-xs">+{fc.contribution} pts</span>
                            </div>
                          </div>
                          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${fc.color} transition-all duration-500`}
                              style={{ width: `${Math.min(fc.score * 10, 100)}%` }}
                            ></div>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">{fc.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Policy Rule Overrides */}
                  {currentAssessment.ruleOverrides?.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-rose-950/20 border border-rose-500/30">
                      <div className="text-xs font-bold text-rose-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" /> Deterministic Policy Overrides Triggered:
                      </div>
                      <div className="space-y-1.5">
                        {currentAssessment.ruleOverrides.map((override, oIdx) => (
                          <div key={oIdx} className="flex items-start gap-2 text-xs text-rose-300">
                            <span className="font-mono text-rose-400">•</span>
                            <div>
                              <strong className="font-mono text-rose-200">{override.rule || override}</strong>
                              {override.reason && <p className="text-[11px] text-rose-400/90">{override.reason}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Explainable Decision Summary */}
                  {currentAssessment.explanation && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
                        <div className="font-semibold text-slate-300 mb-1">Triggered Rationale:</div>
                        <p className="text-slate-400 leading-relaxed">
                          {currentAssessment.explanation.reason ||
                            (currentAssessment.isApprovalRequired
                              ? 'Action carries potential financial, irreversible or sensitive data impact requiring human validation.'
                              : 'Action is read-only or low risk, permitted for autonomous execution.')}
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
                        <div className="font-semibold text-slate-300 mb-1">Recommended Operator Action:</div>
                        <p className="text-slate-400 leading-relaxed">
                          {currentAssessment.explanation.recommendation ||
                            (currentAssessment.isApprovalRequired
                              ? 'Inspect parameter details, review financial implications, and submit cryptographic authorization.'
                              : 'Autonomous execution authorized; proceed with continuous observation.')}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-6 text-center text-slate-500 text-sm">
                  No risk assessments recorded for this task.
                </div>
              )}

              {/* Verifications & Checkpoints Trail */}
              {xaiData.verifications?.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-800/30 border border-slate-800 space-y-3">
                  <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Post-Execution Verification Results
                  </div>
                  <div className="space-y-2">
                    {xaiData.verifications.map((v, vIdx) => (
                      <div
                        key={vIdx}
                        className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 flex items-start justify-between text-xs"
                      >
                        <div className="space-y-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            v.status === 'SUCCESS' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                            v.status === 'UNCERTAIN' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                            'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}>
                            {v.status}
                          </span>
                          <p className="text-slate-300 font-mono text-[11px] mt-1">{v.evidence || 'Verification recorded.'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Cryptographically sealed & explainable audit record</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
