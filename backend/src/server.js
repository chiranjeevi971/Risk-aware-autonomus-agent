const http = require('http');
const app = require('./app');
const { PORT } = require('./config/constants');
const { initializeSocket } = require('./services/socketService');

const server = http.createServer(app);

// Initialize Socket.IO
const io = initializeSocket(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 Risk-Aware Agent Backend Server Running on Port ${PORT}`);
    console.log(`📡 WebSocket Gateway Initialized with JWT Handshake Auth`);
    console.log(`🌐 Health endpoint: http://localhost:${PORT}/health`);
    console.log(`=======================================================`);
  });
}

module.exports = { app, server, io };
