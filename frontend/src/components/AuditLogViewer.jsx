import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Search, 
  Filter, 
  Download, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  ShieldCheck, 
  ShieldAlert, 
  ChevronDown, 
  ChevronRight, 
  Eye, 
  Layers,
  Radio
} from 'lucide-react';
import { auditApi } from '../services/api';
import { useSocket } from '../context/SocketContext';

export default function AuditLogViewer({ onOpenXAI }) {
  const { socketService } = useSocket();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [limit, setLimit] = useState(50);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await auditApi.getLogs({
        eventType: eventTypeFilter || undefined,
        limit,
      });
      if (res.success) {
        setLogs(res.logs);
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [eventTypeFilter, limit]);

  // Real-time listener for newly streamed audit events
  useEffect(() => {
    if (socketService) {
      const handleNewAudit = (newLog) => {
        setLogs((prev) => [newLog, ...prev.slice(0, 99)]);
      };

      socketService.on('audit:logged', handleNewAudit);
      return () => {
        socketService.off('audit:logged', handleNewAudit);
      };
    }
  }, [socketService]);

  const toggleExpand = (id) => {
    setExpandedLogId(expandedLogId === id ? null : id);
  };

  const filteredLogs = logs.filter((log) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (log.task_id && log.task_id.toLowerCase().includes(term)) ||
      (log.action_name && log.action_name.toLowerCase().includes(term)) ||
      (log.event_type && log.event_type.toLowerCase().includes(term)) ||
      (log.policy_decision && log.policy_decision.toLowerCase().includes(term))
    );
  });

  const getEventBadge = (type) => {
    switch (type) {
      case 'TASK_SUBMITTED':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'SUBTASK_EXECUTED':
      case 'TASK_COMPLETED':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'APPROVAL_REQUESTED':
      case 'APPROVAL_RESOLVED':
        return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      case 'TASK_FAILED':
      case 'SUBTASK_FAILED':
        return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
      case 'SECURITY_BLOCKED':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'TASK_PAUSED':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      default:
        return 'bg-slate-700/40 text-slate-300 border-slate-700';
    }
  };

  const getRiskScoreBadge = (score) => {
    if (score === null || score === undefined) return null;
    const num = parseFloat(score);
    if (num >= 60) {
      return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">{num} (HIGH)</span>;
    }
    if (num >= 30) {
      return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">{num} (MED)</span>;
    }
    return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">{num} (LOW)</span>;
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-950/40 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/30">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              Structured Audit Trail & Compliance Log
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                <Radio className="w-2.5 h-2.5 animate-pulse" />
                Live Stream
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Immutable event log with automatic parameter redaction and forensic traceability
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors"
            title="Refresh logs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3 bg-slate-950/20 border-b border-slate-800/80 flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search audit trail by task ID, action, event type or policy decision..."
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={eventTypeFilter}
            onChange={(e) => setEventTypeFilter(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Event Types</option>
            <option value="TASK_SUBMITTED">TASK_SUBMITTED</option>
            <option value="SUBTASK_EXECUTED">SUBTASK_EXECUTED</option>
            <option value="APPROVAL_REQUESTED">APPROVAL_REQUESTED</option>
            <option value="APPROVAL_RESOLVED">APPROVAL_RESOLVED</option>
            <option value="TASK_COMPLETED">TASK_COMPLETED</option>
            <option value="TASK_FAILED">TASK_FAILED</option>
            <option value="TASK_PAUSED">TASK_PAUSED</option>
            <option value="TASK_CANCELLED">TASK_CANCELLED</option>
            <option value="SECURITY_BLOCKED">SECURITY_BLOCKED</option>
          </select>

          <span className="text-xs text-slate-500 font-mono">
            {filteredLogs.length} events
          </span>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="flex-1 overflow-y-auto min-h-[300px]">
        {loading && logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mb-2"></div>
            <p className="text-xs text-slate-400">Loading audit records...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            No audit log records match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {filteredLogs.map((log) => {
              const isExpanded = expandedLogId === log.id;
              return (
                <div key={log.id} className="transition-colors hover:bg-slate-800/30">
                  <div
                    onClick={() => toggleExpand(log.id)}
                    className="p-3 flex items-center justify-between cursor-pointer select-none gap-2 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button className="text-slate-500 hover:text-slate-300">
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>

                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${getEventBadge(log.event_type)}`}>
                          {log.event_type}
                        </span>
                        {log.risk_score !== null && getRiskScoreBadge(log.risk_score)}
                      </div>

                      <div className="truncate">
                        <span className="font-semibold text-slate-200 mr-2">
                          {log.action_name || log.task_id || 'System Event'}
                        </span>
                        {log.policy_decision && (
                          <span className="text-slate-400 text-[11px] font-mono hidden md:inline">
                            [{log.policy_decision}]
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {log.execution_outcome && (
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          log.execution_outcome === 'SUCCESS' ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'
                        }`}>
                          {log.execution_outcome}
                        </span>
                      )}

                      <span className="text-[11px] text-slate-500 font-mono">
                        {new Date(log.timestamp || log.created_at).toLocaleTimeString()}
                      </span>

                      {log.task_id && onOpenXAI && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenXAI(log.task_id);
                          }}
                          className="px-2 py-1 text-[10px] font-medium text-indigo-400 hover:text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 rounded border border-indigo-500/20 flex items-center gap-1 transition-colors"
                          title="View Explainable AI breakdown"
                        >
                          <Eye className="w-3 h-3" />
                          XAI
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Detail Panel */}
                  {isExpanded && (
                    <div className="px-10 pb-4 pt-1 bg-slate-950/40 border-t border-slate-800/40 text-xs space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                        <div>
                          <span className="text-slate-500">Log ID:</span>{' '}
                          <span className="text-slate-300">{log.id}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Task ID:</span>{' '}
                          <span className="text-slate-300">{log.task_id || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">Subtask ID:</span>{' '}
                          <span className="text-slate-300">{log.subtask_id || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">IP Address:</span>{' '}
                          <span className="text-slate-300">{log.ip_address || '127.0.0.1'}</span>
                        </div>
                      </div>

                      {/* Redacted Parameters JSON Display */}
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          Sanitized Parameters Payload (Sensitive Secrets Redacted):
                        </div>
                        <pre className="p-2.5 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300 font-mono overflow-x-auto max-h-40">
                          {log.redacted_params_json || (log.redacted_params ? JSON.stringify(log.redacted_params, null, 2) : 'No parameters logged.')}
                        </pre>
                      </div>

                      {log.verification_result && (
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-slate-400">Post-Verification Status:</span>
                          <span className="font-mono text-emerald-400 font-semibold">{log.verification_result}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
