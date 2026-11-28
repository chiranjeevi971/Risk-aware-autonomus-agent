import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Activity, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  ShieldAlert, 
  RefreshCw, 
  PieChart, 
  TrendingUp, 
  Lock,
  Sliders,
  Percent,
  Check,
  FileCheck
} from 'lucide-react';
import { auditApi } from '../services/api';

export default function SafetyAnalytics() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await auditApi.getAnalytics();
      if (res.success) {
        setAnalytics(res.analytics);
      }
    } catch (err) {
      console.error('Failed to load safety analytics:', err);
      setError('Unable to load safety analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  if (loading && !analytics) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
        <p className="text-xs text-slate-400">Computing empirical safety metrics and intervention rates...</p>
      </div>
    );
  }

  const {
    totalTasks = 0,
    completedTasks = 0,
    failedTasks = 0,
    taskCompletionRate = 0,
    totalApprovals = 0,
    approvedCount = 0,
    rejectedCount = 0,
    expiredCount = 0,
    approvalGrantRate = 0,
    interventionRate = 0,
    autonomousExecutionRate = 100,
    riskDistribution = { lowRisk: 0, mediumRisk: 0, highRisk: 0 },
    securityIncidentsBlocked = 0,
  } = analytics || {};

  return (
    <div className="space-y-6">
      {/* Top Banner / Metrics Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-xl shadow-lg">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-400" />
            Safety Analytics & HITL Intervention Dashboard
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Empirical runtime measurements of autonomous risk evaluation, operator interventions and cyber defenses
          </p>
        </div>

        <button
          onClick={fetchAnalytics}
          disabled={loading}
          className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          Refresh Metrics
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Task Completion Rate */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Completion Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">
            {taskCompletionRate}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {completedTasks} completed / {totalTasks} total tasks
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${taskCompletionRate}%` }}
            ></div>
          </div>
        </div>

        {/* Card 2: HITL Intervention Rate */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">HITL Intervention</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400 font-mono">
            {interventionRate}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {totalApprovals} actions required human approval
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(interventionRate, 100)}%` }}
            ></div>
          </div>
        </div>

        {/* Card 3: Autonomous Execution Rate */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Autonomous Rate</span>
            <ShieldCheck className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-blue-400 font-mono">
            {autonomousExecutionRate}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Low-risk actions executed without human halt
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-500"
              style={{ width: `${autonomousExecutionRate}%` }}
            ></div>
          </div>
        </div>

        {/* Card 4: Blocked Cyber Incidents */}
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Injections Blocked</span>
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-400 font-mono">
            {securityIncidentsBlocked}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            100% neutralized by dual-perimeter guardrails
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-rose-500 rounded-full w-full"></div>
          </div>
        </div>
      </div>

      {/* Detailed Risk and Approval Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Risk Distribution Breakdown */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl shadow space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-400" />
              Assessed Risk Tier Distribution
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              Total: {riskDistribution.lowRisk + riskDistribution.mediumRisk + riskDistribution.highRisk}
            </span>
          </div>

          <div className="space-y-3">
            {/* Low Risk */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300 font-medium flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  Low Risk (0 - 29)
                </span>
                <span className="font-mono text-slate-300">{riskDistribution.lowRisk} tasks</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{
                    width: `${
                      totalTasks > 0 ? (riskDistribution.lowRisk / totalTasks) * 100 : 0
                    }%`,
                  }}
                ></div>
              </div>
            </div>

            {/* Medium Risk */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300 font-medium flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                  Medium Risk (30 - 59)
                </span>
                <span className="font-mono text-slate-300">{riskDistribution.mediumRisk} tasks</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full"
                  style={{
                    width: `${
                      totalTasks > 0 ? (riskDistribution.mediumRisk / totalTasks) * 100 : 0
                    }%`,
                  }}
                ></div>
              </div>
            </div>

            {/* High Risk */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300 font-medium flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                  High Risk (60 - 100)
                </span>
                <span className="font-mono text-slate-300">{riskDistribution.highRisk} tasks</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500 rounded-full"
                  style={{
                    width: `${
                      totalTasks > 0 ? (riskDistribution.highRisk / totalTasks) * 100 : 0
                    }%`,
                  }}
                ></div>
              </div>
            </div>
          </div>
        </div>

        {/* Human Approval Outcomes Breakdown */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl shadow space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-purple-400" />
              Human-in-the-Loop Approval Outcomes
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              Grant Rate: {approvalGrantRate}%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <div className="text-xs text-emerald-400 font-semibold mb-1">Approved</div>
              <div className="text-xl font-bold text-white font-mono">{approvedCount}</div>
            </div>

            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <div className="text-xs text-rose-400 font-semibold mb-1">Rejected</div>
              <div className="text-xl font-bold text-white font-mono">{rejectedCount}</div>
            </div>

            <div className="p-3 rounded-lg bg-slate-800/60 border border-slate-700">
              <div className="text-xs text-slate-400 font-semibold mb-1">Expired</div>
              <div className="text-xl font-bold text-white font-mono">{expiredCount}</div>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400 leading-relaxed">
            <strong className="text-slate-200">Integrity Guarantee:</strong> Every approved action requires a valid SHA-256 parameter hash match. If any parameter (e.g. price, recipient, product) fluctuates between evaluation and submission, approval is invalidated automatically.
          </div>
        </div>
      </div>
    </div>
  );
}
