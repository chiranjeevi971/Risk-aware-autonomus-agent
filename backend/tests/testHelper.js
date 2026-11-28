const http = require('http');
const mockApp = require('../../mock_sites/server');

let sharedMockServer = null;

async function ensureMockServer() {
  if (sharedMockServer && sharedMockServer.listening) {
    return sharedMockServer;
  }

  return new Promise((resolve) => {
    const server = http.createServer(mockApp);
    server.listen(4000, () => {
      sharedMockServer = server;
      console.log('[TEST HELPER] Mock Applications Server running on port 4000');
      resolve(server);
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        // Port 4000 is already occupied by mock server instance
        resolve(null);
      } else {
        console.warn('[TEST HELPER] Mock server listen warning:', err.message);
        resolve(null);
      }
    });
  });
}

async function closeMockServer() {
  if (sharedMockServer && sharedMockServer.listening) {
    await new Promise((resolve) => sharedMockServer.close(resolve));
    sharedMockServer = null;
    console.log('[TEST HELPER] Mock Applications Server closed');
  }
}

module.exports = {
  ensureMockServer,
  closeMockServer,
};
