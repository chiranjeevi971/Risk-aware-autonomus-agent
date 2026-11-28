import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

class SocketService {
  constructor() {
    this.socket = null;
    this.connected = false;
  }

  connect(token) {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    const authToken = token || localStorage.getItem('risk_agent_token');
    if (!authToken) {
      console.warn('[SOCKET SERVICE] No token available for connection.');
      return null;
    }

    this.socket = io(SOCKET_URL, {
      auth: { token: authToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this.connected = true;
      console.log(`[SOCKET SERVICE] Connected with ID: ${this.socket.id}`);
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      console.log(`[SOCKET SERVICE] Disconnected: ${reason}`);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[SOCKET SERVICE] Connection Error:', err.message);
    });

    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
    }
  }

  joinTask(taskId) {
    if (this.socket && this.connected) {
      this.socket.emit('task:join', { taskId });
    }
  }

  leaveTask(taskId) {
    if (this.socket && this.connected) {
      this.socket.emit('task:leave', { taskId });
    }
  }

  sendPing(data = {}) {
    if (this.socket && this.connected) {
      this.socket.emit('client:ping', data);
    }
  }

  on(event, callback) {
    if (this.socket) {
      this.socket.on(event, callback);
    }
  }

  off(event, callback) {
    if (this.socket) {
      this.socket.off(event, callback);
    }
  }
}

export const socketService = new SocketService();
export default socketService;
