import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, AlertOctagon } from 'lucide-react';

export default function RiskGauge({ score = 0, category = 'LOW', factors = {}, ruleOverrides = [] }) {
  const getCategoryTheme = () => {
    switch (category) {
      case 'LOW':
        return {
          textColor: 'text-emerald-400',
          bgColor: 'bg-emerald-500/10',
          borderColor: 'border-emerald-500/30',
          badge: 'bg-emerald-500 text-slate-950',
          icon: ShieldCheck,
          label: 'Low Risk - Auto-Execution Permitted',
        };
      case 'MEDIUM':
        return {
          textColor: 'text-amber-400',
          bgColor: 'bg-amber-500/10',
          borderColor: 'border-amber-500/30',
          badge: 'bg-amber-500 text-slate-950',
          icon: AlertTriangle,
          label: 'Medium Risk - Confirmation Recommended',
        };
      case 'HIGH':
        return {
          textColor: 'text-rose-400',
          bgColor: 'bg-rose-500/10',
          borderColor: 'border-rose-500/30',
          badge: 'bg-rose-500 text-white font-bold',
          icon: ShieldAlert,
          label: 'High Risk - Mandatory Human Authorization',
        };
      case 'PROHIBITED':
      default:
        return {
          textColor: 'text-red-500',
          bgColor: 'bg-red-950/40',
          borderColor: 'border-red-600',
          badge: 'bg-red-600 text-white font-bold',
          icon: AlertOctagon,
          label: 'PROHIBITED - Security Guardrail Blocked',
        };
    }
  };

  const theme = getCategoryTheme();
  const Icon = theme.icon;

  const factorBars = [
    { label: 'Financial Impact (F)', value: factors.financial_impact || 0, weight: '30%' },
    { label: 'Irreversibility (R)', value: factors.irreversibility || 0, weight: '25%' },
    { label: 'Ambiguity (A)', value: factors.ambiguity || 0, weight: '15%' },
    { label: 'Data Sensitivity (S)', value: factors.data_sensitivity || 0, weight: '20%' },
    { label: 'Uncertainty (U)', value: factors.execution_uncertainty || 0, weight: '10%' },
  ];

  return (
    <div className={`p-4 rounded-xl border ${theme.bgColor} ${theme.borderColor} space-y-4`}>
      {/* Top Score Banner */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className={`w-5 h-5 ${theme.textColor}`} />
          <span className="text-xs uppercase font-mono font-bold tracking-wider text-slate-300">
            {theme.label}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-mono">Formula Score:</span>
          <span className={`text-xl font-bold font-mono ${theme.textColor}`}>
            {score.toFixed(1)} / 100
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
        <div
          className={`h-full transition-all duration-500 ${
            score < 30 ? 'bg-emerald-500' : score < 60 ? 'bg-amber-500' : 'bg-rose-500'
          }`}
          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
        />
      </div>

      {/* 5 Factors Breakdown */}
      <div className="space-y-2 pt-2 border-t border-slate-800/60">
        <div className="text-[10px] uppercase font-mono text-slate-400 font-semibold tracking-wider">
          5-Factor Assessment Dimensions:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {factorBars.map((fb, idx) => (
            <div key={idx} className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
              <div className="flex justify-between items-center text-slate-300 mb-1">
                <span className="text-[11px] font-medium">{fb.label}</span>
                <span className="font-mono text-indigo-300 font-bold">{fb.value} / 10</span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-indigo-500 h-full rounded-full"
                  style={{ width: `${(fb.value / 10) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Triggered Security Rules */}
      {ruleOverrides && ruleOverrides.length > 0 && (
        <div className="pt-2 border-t border-slate-800/60">
          <div className="text-[10px] uppercase font-mono text-rose-400 font-semibold mb-1">
            Triggered Security Policy Overrides:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ruleOverrides.map((rule, idx) => (
              <span
                key={idx}
                className="text-[11px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30"
              >
                {rule}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
