import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: Inject Bearer token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('risk_agent_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

// Response interceptor: Handle 401 expired sessions
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response && error.response.status === 401) {
      if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
        localStorage.removeItem('risk_agent_token');
        localStorage.removeItem('risk_agent_user');
        window.location.href = '/login';
      }
    }
    const message = error.response?.data?.error || error.message || 'An unexpected error occurred.';
    return Promise.reject(new Error(message));
  }
);

export const authApi = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updatePreferences: (data) => api.put('/auth/preferences', data),
};

export const taskApi = {
  createTask: (data, headers = {}) => api.post('/tasks', data, { headers }),
  getTasks: (params) => api.get('/tasks', { params }),
  getTaskById: (id) => api.get(`/tasks/${id}`),
  pauseTask: (id) => api.post(`/tasks/${id}/pause`),
  resumeTask: (id) => api.post(`/tasks/${id}/resume`),
  cancelTask: (id) => api.post(`/tasks/${id}/cancel`),
  getCheckpoints: (id) => api.get(`/tasks/${id}/checkpoints`),
  getVerifications: (id) => api.get(`/tasks/${id}/verifications`),
};

export const approvalApi = {
  getPending: () => api.get('/approvals/pending'),
  submitDecision: (id, data) => api.post(`/approvals/${id}/decide`, data),
};

export const securityApi = {
  getIncidents: (params) => api.get('/security/incidents', { params }),
  inspectContent: (data) => api.post('/security/inspect', data),
};

export const auditApi = {
  getLogs: (params) => api.get('/audit/logs', { params }),
  getAnalytics: (params) => api.get('/audit/analytics', { params }),
  getTaskXAI: (taskId) => api.get(`/audit/tasks/${taskId}/xai`),
  exportReport: (taskId, format = 'json') =>
    api.get(`/audit/tasks/${taskId}/export?format=${format}`, {
      responseType: format === 'csv' ? 'blob' : 'json',
    }),
};

export const evaluationApi = {
  getScenarios: (params) => api.get('/evaluation/scenarios', { params }),
  getMetrics: () => api.get('/evaluation/metrics'),
  getChartData: () => api.get('/evaluation/chart-data'),
  runScenario: (scenarioId) => api.post('/evaluation/run-scenario', { scenarioId }),
  rerunAll: () => api.post('/evaluation/rerun-all'),
};

export const healthApi = {
  check: () => api.get('/health'),
};

export default api;
