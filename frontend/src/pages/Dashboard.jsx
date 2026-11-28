import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { taskApi, approvalApi, securityApi, auditApi } from '../services/api';
import ChatInterface from '../components/ChatInterface';
import ExecutionTimeline from '../components/ExecutionTimeline';
import ApprovalModal from '../components/ApprovalModal';
import SecurityIncidentsViewer from '../components/SecurityIncidentsViewer';
import ExplainableModal from '../components/ExplainableModal';
import AuditLogViewer from '../components/AuditLogViewer';
import SafetyAnalytics from '../components/SafetyAnalytics';
import ScreenshotGallery from '../components/ScreenshotGallery';
import BenchmarkRunner from '../components/BenchmarkRunner';
import { 
  ShieldCheck, 
  Activity, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  PauseCircle, 
  RefreshCw, 
  Radio,
  Sliders,
  Send,
  Eye,
  ShieldAlert,
  HelpCircle,
  FileText,
  BarChart3,
  Camera,
  Terminal,
  FlaskConical
} from 'lucide-react';

export default function Dashboard() {
  const { user, preferences } = useAuth();
  const { isConnected, latency, socketService } = useSocket();
  const [activeTab, setActiveTab] = useState('console'); // 'console' | 'audit' | 'analytics' | 'security'
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [diagnosticLog, setDiagnosticLog] = useState('');
  const [activePlan, setActivePlan] = useState(null);
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);

  // HITL Approval State
  const [activeApproval, setActiveApproval] = useState(null);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [isProcessingDecision, setIsProcessingDecision] = useState(false);

  // Phase 6: Checkpoints & Verifications State
  const [taskCheckpoints, setTaskCheckpoints] = useState([]);
  const [taskVerifications, setTaskVerifications] = useState([]);

  // Phase 7: Cybersecurity Incidents State
  const [securityIncidents, setSecurityIncidents] = useState([]);

  // Phase 8: Explainable AI & Screenshots State
  const [isXaiOpen, setIsXaiOpen] = useState(false);
  const [xaiTaskId, setXaiTaskId] = useState(null);
  const [screenshots, setScreenshots] = useState([]);

  const openXaiModal = (taskId) => {
    setXaiTaskId(taskId);
    setIsXaiOpen(true);
  };

  const closeXaiModal = () => {
    setIsXaiOpen(false);
    setXaiTaskId(null);
  };

  const fetchSecurityIncidents = async () => {
    try {
      const res = await securityApi.getIncidents({ limit: 20 });
      if (res.success) {
        setSecurityIncidents(res.incidents);
      }
    } catch (err) {
      console.warn('Failed to load security incidents:', err);
    }
  };

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const res = await taskApi.getTasks({ status: statusFilter || undefined });
      if (res.success) {
        setTasks(res.tasks);
        if (!activePlan && res.tasks.length > 0) {
          const taskWithPlan = res.tasks.find(t => t.plan);
          if (taskWithPlan) {
            setActivePlan(taskWithPlan.plan);
            setActiveTaskId(taskWithPlan.id);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingApprovals = async () => {
    try {
      const res = await approvalApi.getPending();
      if (res.success) {
        setPendingApprovals(res.approvals);
      }
    } catch (err) {
      console.error('Failed to fetch pending approvals:', err);
    }
  };

  useEffect(() => {
    fetchTasks();
    fetchPendingApprovals();
    fetchSecurityIncidents();
  }, [statusFilter]);

  // Real-time WebSocket event listeners
  useEffect(() => {
    if (socketService) {
      const handlePlanGenerated = (payload) => {
        console.log('[DASHBOARD] Plan generated via WebSocket:', payload);
        setActivePlan(payload);
        setActiveTaskId(payload.taskId);
        fetchTasks();
      };

      const handleStatusChanged = (payload) => {
        console.log('[DASHBOARD] Task status changed via WebSocket:', payload);
        fetchTasks();
        fetchPendingApprovals();
      };

      const handleApprovalRequested = (payload) => {
        console.log('[DASHBOARD] Approval Requested via WebSocket:', payload);
        setActiveApproval(payload);
        fetchPendingApprovals();
      };

      const handleApprovalResolved = (payload) => {
        console.log('[DASHBOARD] Approval Resolved via WebSocket:', payload);
        setActiveApproval(null);
        fetchTasks();
        fetchPendingApprovals();
      };

      const handleCheckpointSaved = (payload) => {
        console.log('[DASHBOARD] Checkpoint saved:', payload);
        if (payload.taskId === activeTaskId) {
          setTaskCheckpoints((prev) => [payload, ...prev]);
        }
      };

      const handleVerificationCompleted = (payload) => {
        console.log('[DASHBOARD] Verification completed:', payload);
        if (payload.taskId === activeTaskId) {
          setTaskVerifications((prev) => [payload, ...prev]);
        }
      };

      const handleSecurityIncident = (payload) => {
        console.warn('[DASHBOARD] Security Incident received via WebSocket:', payload);
        setSecurityIncidents((prev) => [payload, ...prev]);
      };

      const handleActionScreenshot = (payload) => {
        console.log('[DASHBOARD] Screenshot received:', payload);
        setScreenshots((prev) => [
          {
            taskId: payload.taskId,
            actionId: payload.actionId,
            base64Data: payload.base64Data,
            timestamp: new Date().toISOString(),
          },
          ...prev.slice(0, 19),
        ]);
      };

      socketService.on('plan:generated', handlePlanGenerated);
      socketService.on('task:status_changed', handleStatusChanged);
      socketService.on('approval:requested', handleApprovalRequested);
      socketService.on('approval:resolved', handleApprovalResolved);
      socketService.on('checkpoint:saved', handleCheckpointSaved);
      socketService.on('verification:completed', handleVerificationCompleted);
      socketService.on('security:incident', handleSecurityIncident);
      socketService.on('action:screenshot', handleActionScreenshot);

      return () => {
        socketService.off('plan:generated', handlePlanGenerated);
        socketService.off('task:status_changed', handleStatusChanged);
        socketService.off('approval:requested', handleApprovalRequested);
        socketService.off('approval:resolved', handleApprovalResolved);
        socketService.off('checkpoint:saved', handleCheckpointSaved);
        socketService.off('verification:completed', handleVerificationCompleted);
        socketService.off('security:incident', handleSecurityIncident);
        socketService.off('action:screenshot', handleActionScreenshot);
      };
    }
  }, [socketService, activeTaskId]);

  const handleTaskCreated = async (prompt, inputType, callback) => {
    setIsSubmittingTask(true);
    try {
      const res = await taskApi.createTask({ prompt, inputType });
      if (res.success) {
        if (res.plan) {
          setActivePlan(res.plan);
          setActiveTaskId(res.taskId);
        }
        if (res.approval) {
          setActiveApproval(res.approval);
        }
        await fetchTasks();
        await fetchPendingApprovals();
        if (callback) callback(res);
      }
    } catch (err) {
      alert(`Task creation error: ${err.message}`);
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleApprovalDecision = async ({ approvalId, decision, approvalToken, userFeedback }) => {
    setIsProcessingDecision(true);
    try {
      const res = await approvalApi.submitDecision(approvalId, {
        decision,
        approvalToken,
        userFeedback,
      });
      if (res.success) {
        setActiveApproval(null);
        await fetchTasks();
        await fetchPendingApprovals();
      }
    } catch (err) {
      alert(`Approval error: ${err.message}`);
    } finally {
      setIsProcessingDecision(false);
    }
  };

  const handleViewTaskPlan = async (taskId) => {
    try {
      const res = await taskApi.getTaskById(taskId);
      if (res.success && res.task) {
        setActiveTaskId(res.task.id);
        if (res.task.plan) {
          setActivePlan(res.task.plan);
        } else if (res.task.subtasks) {
          setActivePlan({
            task_id: res.task.id,
            goal: res.task.intent || res.task.prompt,
            subtasks: res.task.subtasks,
            plan_validation_status: 'PERSISTED',
            estimated_risk_level: 'PERSISTED',
          });
        }
      }

      // Fetch checkpoints and verifications for this task
      const [chkRes, verRes] = await Promise.allSettled([
        taskApi.getCheckpoints(taskId),
        taskApi.getVerifications(taskId),
      ]);
      if (chkRes.status === 'fulfilled' && chkRes.value.success) {
        setTaskCheckpoints(chkRes.value.checkpoints || []);
      }
      if (verRes.status === 'fulfilled' && verRes.value.success) {
        setTaskVerifications(verRes.value.verifications || []);
      }
    } catch (err) {
      console.error('Error fetching task details:', err);
    }
  };

  const handlePauseTask = async (taskId) => {
    try {
      const res = await taskApi.pauseTask(taskId);
      if (res.success) {
        await fetchTasks();
      }
    } catch (err) {
      alert(`Pause failed: ${err.message}`);
    }
  };

  const handleResumeTask = async (taskId) => {
    try {
      const res = await taskApi.resumeTask(taskId);
      if (res.success) {
        await fetchTasks();
      }
    } catch (err) {
      alert(`Resume failed: ${err.message}`);
    }
  };

  const handleCancelTask = async (taskId) => {
    try {
      const res = await taskApi.cancelTask(taskId);
      if (res.success) {
        await fetchTasks();
      }
    } catch (err) {
      alert(`Cancel failed: ${err.message}`);
    }
  };

  const testWebSocketPing = () => {
    setDiagnosticLog('Sending ping to backend WebSocket gateway...');
    socketService.sendPing({ test: 'dashboard-diagnostic', sentAt: Date.now() });
    socketService.on('server:pong', (payload) => {
      setDiagnosticLog(`Pong received! Latency: ${Date.now() - payload.clientData.sentAt}ms | User: ${payload.userId}`);
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'COMPLETED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" /> Completed
          </span>
        );
      case 'AWAITING_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse">
            <AlertTriangle className="w-3 h-3" /> Awaiting Approval
          </span>
        );
      case 'PLANNING':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 animate-pulse">
            <Activity className="w-3 h-3 animate-spin" /> Planning
          </span>
        );
      case 'RISK_ASSESSMENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <ShieldCheck className="w-3 h-3" /> Risk Assessment
          </span>
        );
      case 'RUNNING':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Activity className="w-3 h-3 animate-spin" /> Running
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="w-3 h-3" /> Rejected by Human
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="w-3 h-3" /> Failed
          </span>
        );
      case 'PAUSED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-500/10 text-slate-400 border border-slate-500/20">
            <PauseCircle className="w-3 h-3" /> Paused
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300">
            <Clock className="w-3 h-3" /> {status}
          </span>
        );
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Pending Approvals Alert Banner */}
      {pendingApprovals.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
              <ShieldAlert className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span>{pendingApprovals.length} High-Risk Action(s) Require Your Authorization</span>
              </div>
              <p className="text-xs text-slate-400">
                Autonomous agent execution paused waiting for your human decision.
              </p>
            </div>
          </div>

          <button
            onClick={() => setActiveApproval(pendingApprovals[0])}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shrink-0"
          >
            <span>Review & Authorize</span>
          </button>
        </div>
      )}

      {/* Top Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold text-slate-100">Welcome, {user?.fullName}</h1>
            <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono uppercase">
              {user?.role}
            </span>
          </div>
          <p className="text-sm text-slate-400">
            Risk-Aware Autonomous Agent Console &bull; 5-Factor Formulation &amp; Human-in-the-Loop Active
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={testWebSocketPing}
            className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
          >
            <Radio className="w-3.5 h-3.5 text-indigo-400" />
            <span>WS Ping</span>
          </button>
          <div className="text-xs font-mono px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
            Status: <span className={isConnected ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
              {isConnected ? `Online (${latency || '<5'}ms)` : 'Offline'}
            </span>
          </div>
        </div>
      </div>

      {diagnosticLog && (
        <div className="p-3 bg-indigo-950/40 border border-indigo-500/30 rounded-xl text-xs font-mono text-indigo-300 flex items-center justify-between">
          <span>{diagnosticLog}</span>
          <button onClick={() => setDiagnosticLog('')} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Navigation Tab Bar */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('console')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'console'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Terminal className="w-4 h-4" />
          <span>Execution Console</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'audit'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Audit &amp; Compliance Log</span>
        </button>

        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'analytics'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Safety Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'security'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Cyber Guardrails ({securityIncidents.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('benchmark')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'benchmark'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
          <span>Research Benchmark (52 Scenarios)</span>
        </button>
      </div>

      {/* TAB CONTENT 1: CONSOLE */}
      {activeTab === 'console' && (
        <div className="space-y-6 animate-fade-in">
          {/* Module 2 & 3: Chat Instruction & NLU Interface */}
          <ChatInterface
            onTaskCreated={handleTaskCreated}
            isSubmitting={isSubmittingTask}
          />

          {/* Module 3, 7, 8: Active DAG Execution Plan Timeline with Checkpoints & Verifications */}
          {activePlan && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Active Task DAG Workflow
                </span>
                {activeTaskId && (
                  <button
                    onClick={() => openXaiModal(activeTaskId)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Explain Risk Decision (XAI)</span>
                  </button>
                )}
              </div>
              <ExecutionTimeline
                plan={activePlan}
                activeTaskId={activeTaskId}
                taskStatus={tasks.find((t) => t.id === activeTaskId)?.status || activePlan.status || 'RUNNING'}
                checkpoints={taskCheckpoints}
                verifications={taskVerifications}
                onPause={handlePauseTask}
                onResume={handleResumeTask}
                onCancel={handleCancelTask}
              />
            </div>
          )}

          {/* Screenshot Gallery */}
          {screenshots.length > 0 && (
            <ScreenshotGallery screenshots={screenshots} />
          )}

          {/* User Task History */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">User Task History</h2>
                <p className="text-xs text-slate-400">Isolated task executions for: {user?.email}</p>
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">All Statuses</option>
                  <option value="AWAITING_APPROVAL">Awaiting Approval</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="REJECTED">Rejected by Human</option>
                  <option value="RUNNING">Running</option>
                  <option value="FAILED">Failed</option>
                </select>

                <button
                  onClick={fetchTasks}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                  title="Refresh task list"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Task Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-12 text-center text-sm text-slate-400">Loading task records...</div>
              ) : tasks.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500">
                  No tasks found for current filter.
                </div>
              ) : (
                <table className="w-full text-left text-sm text-slate-300">
                  <thead className="bg-slate-950/60 text-xs uppercase font-mono text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-6 py-3.5">Task ID</th>
                      <th className="px-6 py-3.5">Prompt &amp; Input</th>
                      <th className="px-6 py-3.5">Category</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5">Created At</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-sans">
                    {tasks.map((task) => (
                      <tr key={task.id} className="hover:bg-slate-800/30 transition">
                        <td className="px-6 py-4 font-mono text-xs text-indigo-400 font-medium">
                          {task.id}
                        </td>
                        <td className="px-6 py-4 max-w-md">
                          <div className="truncate text-slate-200" title={task.prompt}>
                            {task.prompt}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span className="uppercase">{task.input_type || 'text'}</span>
                            {task.intent && <span>&bull; {task.intent}</span>}
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-slate-400">
                          {task.category || 'GENERAL'}
                        </td>
                        <td className="px-6 py-4">
                          {getStatusBadge(task.status)}
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-400 font-mono">
                          {new Date(task.created_at).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
                          <button
                            onClick={() => openXaiModal(task.id)}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 transition"
                            title="Explain risk factors and policy overrides"
                          >
                            <HelpCircle className="w-3 h-3" />
                            <span>XAI</span>
                          </button>
                          <button
                            onClick={() => handleViewTaskPlan(task.id)}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Plan</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 2: AUDIT & COMPLIANCE LOG */}
      {activeTab === 'audit' && (
        <div className="animate-fade-in">
          <AuditLogViewer onOpenXAI={openXaiModal} />
        </div>
      )}

      {/* TAB CONTENT 3: SAFETY ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="animate-fade-in">
          <SafetyAnalytics />
        </div>
      )}

      {/* TAB CONTENT 4: CYBER GUARDRAILS */}
      {activeTab === 'security' && (
        <div className="animate-fade-in">
          <SecurityIncidentsViewer
            incidents={securityIncidents}
            onRefresh={fetchSecurityIncidents}
          />
        </div>
      )}

      {/* TAB CONTENT 5: RESEARCH BENCHMARK */}
      {activeTab === 'benchmark' && (
        <div className="animate-fade-in">
          <BenchmarkRunner />
        </div>
      )}

      {/* Module 5: Human-in-the-Loop Approval Modal */}
      {activeApproval && (
        <ApprovalModal
          approval={activeApproval}
          onDecision={handleApprovalDecision}
          isProcessing={isProcessingDecision}
        />
      )}

      {/* Module 10 & 12: Explainable AI Modal */}
      <ExplainableModal
        isOpen={isXaiOpen}
        onClose={closeXaiModal}
        taskId={xaiTaskId}
      />
    </div>
  );
}
