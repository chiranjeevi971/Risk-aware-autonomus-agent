const { Server } = require('socket.io');
const { verifyToken } = require('../utils/crypto');
const { SOCKET_EVENTS } = require('../config/constants');

let io = null;

function initializeSocket(httpServer, corsOptions) {
  io = new Server(httpServer, {
    cors: corsOptions,
    pingTimeout: 30000,
    pingInterval: 25000,
  });

  // Authentication Middleware for WebSocket Connections
  io.use((socket, next) => {
    const authHeader = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
    let token = null;

    if (authHeader) {
      token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    }

    if (!token) {
      console.warn(`[SOCKET] Connection rejected: No token provided from socket ${socket.id}`);
      return next(new Error('Authentication error: token required'));
    }

    const decoded = verifyToken(token);
    if (!decoded || !decoded.userId) {
      console.warn(`[SOCKET] Connection rejected: Invalid token from socket ${socket.id}`);
      return next(new Error('Authentication error: invalid token'));
    }

    // Attach verified user to socket instance
    socket.user = decoded;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.user.userId;
    const userRoom = `user:${userId}`;

    // Join private user room automatically
    socket.join(userRoom);
    console.log(`[SOCKET CONNECTED] User: ${userId} (${socket.user.email}) | Socket: ${socket.id}`);

    // Client request to join task-specific real-time room
    socket.on(SOCKET_EVENTS.JOIN_TASK, ({ taskId }) => {
      if (taskId) {
        const taskRoom = `task:${taskId}`;
        socket.join(taskRoom);
        console.log(`[SOCKET] Socket ${socket.id} joined ${taskRoom}`);
        socket.emit('task:joined', { taskId, status: 'joined' });
      }
    });

    // Client request to leave task room
    socket.on(SOCKET_EVENTS.LEAVE_TASK, ({ taskId }) => {
      if (taskId) {
        const taskRoom = `task:${taskId}`;
        socket.leave(taskRoom);
        console.log(`[SOCKET] Socket ${socket.id} left ${taskRoom}`);
      }
    });

    // Ping / Pong diagnostics
    socket.on('client:ping', (data) => {
      socket.emit('server:pong', {
        receivedAt: new Date().toISOString(),
        clientData: data,
        userId,
      });
    });

    socket.on('disconnect', (reason) => {
      console.log(`[SOCKET DISCONNECTED] User: ${userId} | Socket: ${socket.id} | Reason: ${reason}`);
    });
  });

  return io;
}

/**
 * Emit an event to a specific user across all their connected devices/tabs
 */
function emitToUser(userId, event, data) {
  if (io) {
    io.to(`user:${userId}`).emit(event, data);
  }
}

/**
 * Emit an event to everyone currently viewing or interacting with a specific task
 */
function emitToTask(taskId, event, data) {
  if (io) {
    io.to(`task:${taskId}`).emit(event, data);
  }
}

/**
 * Global broadcast event
 */
function broadcast(event, data) {
  if (io) {
    io.emit(event, data);
  }
}

function getIO() {
  return io;
}

module.exports = {
  initializeSocket,
  emitToUser,
  emitToTask,
  broadcast,
  getIO,
};
