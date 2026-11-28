import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Shield, ShieldAlert, Activity, User, LogOut, Sliders } from 'lucide-react';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { isConnected, latency } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand & Logo */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 group-hover:bg-indigo-500/20 transition">
            <Shield className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <div className="font-semibold text-slate-100 flex items-center gap-2">
              Risk-Aware AI Web Agent
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                HITL Control
              </span>
            </div>
            <div className="text-xs text-slate-400">Autonomous Web Agent Safety Framework</div>
          </div>
        </Link>

        {/* Right Section */}
        {isAuthenticated ? (
          <div className="flex items-center gap-4">
            {/* Real-time Socket Indicator */}
            <div
              className={`flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-mono border ${
                isConnected
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              {isConnected ? (
                <span>WS Live {latency ? `(${latency}ms)` : ''}</span>
              ) : (
                <span>WS Disconnected</span>
              )}
            </div>

            {/* Navigation links */}
            <Link
              to="/"
              className={`text-sm px-3 py-1.5 rounded-lg transition ${
                location.pathname === '/' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Dashboard
            </Link>

            <Link
              to="/preferences"
              className={`flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg transition ${
                location.pathname === '/preferences' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-4 h-4" />
              Safety Policies
            </Link>

            {/* User Profile Chip */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
              <div className="text-right">
                <div className="text-sm font-medium text-slate-200">{user?.fullName}</div>
                <div className="text-xs text-slate-400 flex items-center justify-end gap-1">
                  <span>{user?.email}</span>
                  <span className="uppercase text-[9px] font-mono px-1 rounded bg-slate-800 text-indigo-300">
                    {user?.role}
                  </span>
                </div>
              </div>
              <button
                onClick={handleLogout}
                title="Log Out"
                className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-sm px-4 py-2 rounded-lg text-slate-300 hover:text-white transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition"
            >
              Register
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}
