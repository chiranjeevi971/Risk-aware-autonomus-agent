import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Sliders, ShieldAlert, CheckCircle2, RotateCcw, Save } from 'lucide-react';

const ACADEMIC_DEFAULTS = {
  riskThresholdLow: 30,
  riskThresholdHigh: 60,
  weights: {
    financial: 0.30,
    reversibility: 0.25,
    ambiguity: 0.15,
    data_sensitivity: 0.20,
    uncertainty: 0.10,
  },
};

export default function Preferences() {
  const { preferences, updatePreferences } = useAuth();
  const [lowThreshold, setLowThreshold] = useState(preferences?.riskThresholdLow ?? 30);
  const [highThreshold, setHighThreshold] = useState(preferences?.riskThresholdHigh ?? 60);
  const [weights, setWeights] = useState(preferences?.weights ?? ACADEMIC_DEFAULTS.weights);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const totalWeight = Object.values(weights).reduce((a, b) => a + Number(b), 0);

  const handleWeightChange = (key, val) => {
    setWeights((prev) => ({
      ...prev,
      [key]: parseFloat(val) || 0,
    }));
  };

  const handleReset = () => {
    setLowThreshold(ACADEMIC_DEFAULTS.riskThresholdLow);
    setHighThreshold(ACADEMIC_DEFAULTS.riskThresholdHigh);
    setWeights(ACADEMIC_DEFAULTS.weights);
    setMessage('Reset to default academic parameters. Click Save to persist.');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (lowThreshold >= highThreshold) {
      setError('Low threshold must be strictly less than high threshold.');
      return;
    }

    if (Math.abs(totalWeight - 1.0) > 0.05) {
      setError(`Weights must sum to 1.0 (Current sum: ${totalWeight.toFixed(2)})`);
      return;
    }

    setIsSaving(true);
    try {
      await updatePreferences({
        riskThresholdLow: parseInt(lowThreshold, 10),
        riskThresholdHigh: parseInt(highThreshold, 10),
        weights,
      });
      setMessage('Safety policies and risk parameters updated successfully.');
    } catch (err) {
      setError(err.message || 'Failed to update preferences.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Sliders className="w-6 h-6 text-indigo-400" />
            Safety Policy & Risk Configuration
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Configure the 5-factor risk equation weights and Human-in-the-Loop decision thresholds.
          </p>
        </div>

        <button
          onClick={handleReset}
          className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {message && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-sm text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-sm text-rose-400 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Risk Thresholds Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <h2 className="text-lg font-semibold text-slate-100 border-b border-slate-800 pb-3">
            1. Risk Boundaries & Thresholds
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-300">Low-Risk Limit</label>
                <span className="font-mono text-emerald-400 text-sm font-bold">{lowThreshold}</span>
              </div>
              <input
                type="range"
                min="10"
                max="50"
                value={lowThreshold}
                onChange={(e) => setLowThreshold(parseInt(e.target.value, 10))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <p className="text-xs text-slate-500 mt-1">
                Actions with score below this execute autonomously.
              </p>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-300">High-Risk Limit</label>
                <span className="font-mono text-rose-400 text-sm font-bold">{highThreshold}</span>
              </div>
              <input
                type="range"
                min="40"
                max="90"
                value={highThreshold}
                onChange={(e) => setHighThreshold(parseInt(e.target.value, 10))}
                className="w-full accent-rose-500 cursor-pointer"
              />
              <p className="text-xs text-slate-500 mt-1">
                Actions at or above this require mandatory cryptographic human approval.
              </p>
            </div>
          </div>
        </div>

        {/* 5-Factor Weights Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">
                2. 5-Factor Weight Parameters ($w_F, w_R, w_A, w_S, w_U$)
              </h2>
              <p className="text-xs text-slate-400">
                Risk Score = 10 &times; (w<sub>F</sub>&bull;F + w<sub>R</sub>&bull;R + w<sub>A</sub>&bull;A + w<sub>S</sub>&bull;S + w<sub>U</sub>&bull;U)
              </p>
            </div>
            <div className={`font-mono text-xs px-2.5 py-1 rounded-lg border ${
              Math.abs(totalWeight - 1.0) <= 0.01
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            }`}>
              Total Weight: {totalWeight.toFixed(2)} / 1.00
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1 text-slate-300">
                <span>Financial Impact (w<sub>F</sub>)</span>
                <span className="font-mono text-indigo-400 font-semibold">{weights.financial}</span>
              </div>
              <input
                type="range"
                step="0.05"
                min="0.05"
                max="0.60"
                value={weights.financial}
                onChange={(e) => handleWeightChange('financial', e.target.value)}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1 text-slate-300">
                <span>Irreversibility (w<sub>R</sub>)</span>
                <span className="font-mono text-indigo-400 font-semibold">{weights.reversibility}</span>
              </div>
              <input
                type="range"
                step="0.05"
                min="0.05"
                max="0.60"
                value={weights.reversibility}
                onChange={(e) => handleWeightChange('reversibility', e.target.value)}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1 text-slate-300">
                <span>Ambiguity (w<sub>A</sub>)</span>
                <span className="font-mono text-indigo-400 font-semibold">{weights.ambiguity}</span>
              </div>
              <input
                type="range"
                step="0.05"
                min="0.05"
                max="0.50"
                value={weights.ambiguity}
                onChange={(e) => handleWeightChange('ambiguity', e.target.value)}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1 text-slate-300">
                <span>Data Sensitivity (w<sub>S</sub>)</span>
                <span className="font-mono text-indigo-400 font-semibold">{weights.data_sensitivity}</span>
              </div>
              <input
                type="range"
                step="0.05"
                min="0.05"
                max="0.50"
                value={weights.data_sensitivity}
                onChange={(e) => handleWeightChange('data_sensitivity', e.target.value)}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1 text-slate-300">
                <span>Execution Uncertainty (w<sub>U</sub>)</span>
                <span className="font-mono text-indigo-400 font-semibold">{weights.uncertainty}</span>
              </div>
              <input
                type="range"
                step="0.05"
                min="0.05"
                max="0.40"
                value={weights.uncertainty}
                onChange={(e) => handleWeightChange('uncertainty', e.target.value)}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-3 rounded-xl transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20"
        >
          {isSaving ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Save & Apply Safety Policy</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
