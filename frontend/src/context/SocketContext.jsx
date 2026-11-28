import React, { createContext, useContext, useState, useEffect } from 'react';
import socketService from '../services/socket';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [latency, setLatency] = useState(null);

  useEffect(() => {
    if (isAuthenticated && token) {
      const socket = socketService.connect(token);
      if (socket) {
        const onConnect = () => setIsConnected(true);
        const onDisconnect = () => setIsConnected(false);
        const onPong = (payload) => {
          if (payload.clientData?.sentAt) {
            setLatency(Date.now() - payload.clientData.sentAt);
          }
        };

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('server:pong', onPong);

        setIsConnected(socket.connected);

        // Periodic heartbeat
        const interval = setInterval(() => {
          if (socket.connected) {
            socketService.sendPing({ sentAt: Date.now() });
          }
        }, 10000);

        return () => {
          clearInterval(interval);
          socket.off('connect', onConnect);
          socket.off('disconnect', onDisconnect);
          socket.off('server:pong', onPong);
        };
      }
    } else {
      setIsConnected(false);
    }
  }, [isAuthenticated, token]);

  return (
    <SocketContext.Provider
      value={{
        isConnected,
        latency,
        socketService,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
