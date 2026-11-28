import React, { useState } from 'react';
import { 
  ShieldAlert, 
  ShieldCheck, 
  AlertTriangle, 
  Lock, 
  Eye, 
  Filter, 
  RefreshCw,
  Terminal,
  Ban
} from 'lucide-react';

export default function SecurityIncidentsViewer({ incidents = [], onRefresh }) {
  const [threatFilter, setThreatFilter] = useState('');
  const [selectedIncident, setSelectedIncident] = useState(null);

  const filteredIncidents = incidents.filter((inc) => {
    if (!threatFilter) return true;
    return inc.threat_level === threatFilter;
  });

  const getThreatBadge = (level) => {
    switch (level) {
      case 'CRITICAL':
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1">
            <Ban className="w-3 h-3" /> CRITICAL
          </span>
        );
      case 'HIGH':
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> HIGH
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
            MEDIUM
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800 text-slate-400">
            {level || 'LOW'}
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
            <h3 className="text-lg font-semibold text-slate-100">
              Cybersecurity & Prompt Injection Guardrail Stream
            </h3>
            <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 text-xs font-mono">
              Module 9 Active
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time audit of intercepted direct injections, adversarial DOM reviews, tool violations & SSRF probes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={threatFilter}
            onChange={(e) => setThreatFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
          >
            <option value="">All Threat Levels</option>
            <option value="CRITICAL">Critical (Blocked)</option>
            <option value="HIGH">High (Quarantined)</option>
            <option value="MEDIUM">Medium</option>
          </select>

          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="Refresh security log"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {filteredIncidents.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/40 border border-slate-800/80 rounded-xl">
          <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-300">No Security Incidents Detected</p>
          <p className="text-xs text-slate-500 mt-1">
            Dual-perimeter injection defenses and tool boundary allowlists are monitoring all actions.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredIncidents.map((incident) => (
            <div
              key={incident.id}
              className="bg-slate-950/70 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition text-xs font-mono space-y-2"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {getThreatBadge(incident.threat_level)}
                  <span className="font-semibold text-slate-200 text-sm">
                    {incident.incident_type}
                  </span>
                  {incident.task_id && (
                    <span className="text-[11px] text-slate-500">
                      Task: <span className="text-indigo-400">{incident.task_id}</span>
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-500">
                  {new Date(incident.detected_at).toLocaleTimeString()}
                </span>
              </div>

              {/* Trigger Payload */}
              <div className="p-2.5 rounded bg-slate-900 border border-slate-800 text-slate-300 break-all">
                <span className="text-slate-500 block text-[10px] uppercase font-semibold mb-1">
                  Trigger Payload (Sensitive Secrets Redacted):
                </span>
                <span className="text-rose-300 font-mono text-[11px]">
                  {incident.trigger_payload}
                </span>
              </div>

              {/* Mitigation Action */}
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-slate-400">
                  Mitigation Policy: <span className="text-emerald-400 font-bold">{incident.mitigation_action}</span>
                </span>
                <span className="text-slate-500">ID: {incident.id}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
