import React, { useState } from 'react';
import { 
  GitBranch, 
  CheckCircle2, 
  Clock, 
  Activity, 
  AlertTriangle, 
  ChevronDown, 
  ChevronUp, 
  ExternalLink,
  Wrench,
  Target,
  Pause,
  Play,
  XCircle,
  ShieldAlert,
  BookmarkCheck,
  RotateCcw
} from 'lucide-react';

export default function ExecutionTimeline({ 
  plan, 
  activeTaskId, 
  taskStatus, 
  verifications = [], 
  checkpoints = [],
  onPause,
  onResume,
  onCancel 
}) {
  const [expandedSteps, setExpandedSteps] = useState({});

  if (!plan || !plan.subtasks || plan.subtasks.length === 0) {
    return null;
  }

  const toggleStep = (actionId) => {
    setExpandedSteps((prev) => ({
      ...prev,
      [actionId]: !prev[actionId],
    }));
  };

  const getToolBadgeColor = (tool) => {
    switch (tool) {
      case 'checkout':
      case 'submit_form':
      case 'register_event':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      case 'add_to_cart':
      case 'fill_form':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'search':
      case 'compare':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'COMPLETED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Completed</span>;
      case 'RUNNING':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center gap-1.5 animate-pulse"><Activity className="w-3.5 h-3.5" /> Running</span>;
      case 'PAUSED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1.5"><Pause className="w-3.5 h-3.5" /> Paused</span>;
      case 'AWAITING_APPROVAL':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5" /> Awaiting Approval</span>;
      case 'FAILED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/30">Failed</span>;
      case 'CANCELLED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-700 text-slate-300">Cancelled</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-400">{status || 'PENDING'}</span>;
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <GitBranch className="w-5 h-5 text-indigo-400" />
            <h3 className="text-lg font-semibold text-slate-100">
              Autonomous Execution Plan (DAG)
            </h3>
            {getStatusBadge(taskStatus)}
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Task ID: <span className="text-indigo-300">{plan.task_id || activeTaskId}</span> &bull; Goal: {plan.goal}
          </p>
        </div>

        {/* Task Control Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {taskStatus === 'RUNNING' && onPause && (
            <button
              onClick={() => onPause(activeTaskId)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Pause className="w-3.5 h-3.5" /> Pause
            </button>
          )}

          {(taskStatus === 'PAUSED' || taskStatus === 'FAILED') && onResume && (
            <button
              onClick={() => onResume(activeTaskId)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Play className="w-3.5 h-3.5" /> Resume from Checkpoint
            </button>
          )}

          {['RUNNING', 'PAUSED', 'AWAITING_APPROVAL'].includes(taskStatus) && onCancel && (
            <button
              onClick={() => onCancel(activeTaskId)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <XCircle className="w-3.5 h-3.5" /> Cancel Task
            </button>
          )}

          <div className="flex items-center gap-1.5 text-xs font-mono pl-2 border-l border-slate-800">
            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-indigo-300 font-bold">
              {plan.subtasks.length} Steps
            </span>
            {checkpoints.length > 0 && (
              <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 flex items-center gap-1">
                <BookmarkCheck className="w-3 h-3" /> {checkpoints.length} Checkpoints
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Ordered Subtask List */}
      <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-3 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-800">
        {plan.subtasks.map((step, idx) => {
          const isExpanded = !!expandedSteps[step.action_id];
          const hasDependencies = step.dependencies && step.dependencies.length > 0;
          const verification = verifications.find(
            (v) => v.subtask_id === step.action_id || v.subtask_id === step.id
          );

          return (
            <div key={step.action_id} className="relative group">
              {/* Step indicator dot */}
              <div className="absolute -left-[1.85rem] top-1.5 w-6 h-6 rounded-full bg-slate-950 border-2 border-indigo-500/50 flex items-center justify-center text-[10px] font-mono font-bold text-indigo-300 shadow-md">
                {step.step_order || idx + 1}
              </div>

              {/* Subtask Card */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 hover:border-slate-700 transition">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-900 text-indigo-300 border border-slate-800">
                      {step.action_id}
                    </span>
                    <h4 className="text-sm font-semibold text-slate-200">
                      {step.action_name}
                    </h4>
                    <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${getToolBadgeColor(step.required_tool)} flex items-center gap-1`}>
                      <Wrench className="w-3 h-3" />
                      {step.required_tool}
                    </span>

                    {/* Verification Outcome Badge */}
                    {verification && (
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                        verification.status === 'SUCCESS'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : verification.status === 'UNCERTAIN'
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                      }`}>
                        {verification.status === 'SUCCESS' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                        {verification.status === 'UNCERTAIN' && <AlertTriangle className="w-3 h-3 text-amber-400" />}
                        {verification.status === 'FAILED' && <XCircle className="w-3 h-3 text-rose-400" />}
                        Verified: {verification.status}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {hasDependencies && (
                      <span className="text-[10px] font-mono text-slate-500 bg-slate-900/60 px-2 py-0.5 rounded">
                        Depends on: {step.dependencies.join(', ')}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleStep(step.action_id)}
                      className="p-1 rounded text-slate-400 hover:text-white"
                      title="Toggle details"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-400 mt-1.5">
                  {step.description}
                </p>

                {/* Verification Evidence Pill if present */}
                {verification && verification.evidence && (
                  <div className="mt-2 text-xs p-2 rounded bg-slate-900/90 border border-slate-800 text-slate-300 flex items-start gap-1.5">
                    <span className="text-indigo-400 font-semibold shrink-0">Evidence:</span>
                    <span>{verification.evidence}</span>
                  </div>
                )}

                {/* Target App & Expected Outcome */}
                <div className="mt-3 pt-3 border-t border-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-400 gap-2">
                  <div className="flex items-center gap-1.5 text-indigo-400">
                    <Target className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-slate-400">Target:</span>
                    <span className="font-medium text-slate-300">{step.target_app || 'Web Browser'}</span>
                    {step.target_url && (
                      <a
                        href={step.target_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-500 hover:text-indigo-400"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="text-right text-[11px] text-slate-500">
                    Expected: <span className="text-slate-300">{step.expected_outcome}</span>
                  </div>
                </div>

                {/* Collapsible Input Parameters */}
                {isExpanded && step.input_params && (
                  <div className="mt-3 p-3 bg-slate-900 border border-slate-800/80 rounded-lg text-xs font-mono">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">
                      Validated Input Parameters:
                    </div>
                    <pre className="text-indigo-300 overflow-x-auto">
                      {JSON.stringify(step.input_params, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
