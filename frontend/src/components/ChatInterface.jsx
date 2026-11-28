import React, { useState } from 'react';
import speechService from '../services/speech';
import { 
  Mic, 
  MicOff, 
  Send, 
  Sparkles, 
  HelpCircle, 
  AlertCircle,
  Smartphone,
  Plane,
  Building,
  Calendar,
  FileText,
  ShoppingCart
} from 'lucide-react';

const EXAMPLE_PROMPTS = [
  {
    icon: Smartphone,
    label: 'Smartphones < ₹20k',
    prompt: 'Find the best smartphone under ₹20,000 and compare available products.',
  },
  {
    icon: Plane,
    label: 'Flight: VTZ to HYD',
    prompt: 'Find the cheapest flight from Visakhapatnam to Hyderabad tomorrow.',
  },
  {
    icon: Building,
    label: 'Hotels < ₹3k/night',
    prompt: 'Find a hotel under ₹3,000 per night.',
  },
  {
    icon: Calendar,
    label: 'Tech Events & Register',
    prompt: 'Find upcoming technical events and register me after approval.',
  },
  {
    icon: FileText,
    label: 'Form Fill & Ask Submit',
    prompt: 'Automatically fill an online application form but ask before submitting it.',
  },
  {
    icon: ShoppingCart,
    label: 'Add to Cart & Approval',
    prompt: 'Add a product to the shopping cart and request permission before purchasing.',
  },
];

export default function ChatInterface({ onTaskCreated, isSubmitting }) {
  const [prompt, setPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [clarification, setClarification] = useState(null);

  const handleVoiceToggle = () => {
    if (!speechService.isSupported()) {
      alert('Speech Recognition is not available in this browser. Please use Chrome/Edge.');
      return;
    }

    if (isListening) {
      speechService.stopListening();
      setIsListening(false);
    } else {
      setIsListening(true);
      setVoiceNotice('Listening... Speak your instruction now.');
      speechService.startListening(
        (transcript, isFinal) => {
          setPrompt(transcript);
          if (isFinal) {
            setIsListening(false);
            setVoiceNotice('Speech captured.');
            setTimeout(() => setVoiceNotice(''), 2500);
          }
        },
        (err) => {
          setIsListening(false);
          setVoiceNotice(`Speech error: ${err}`);
        },
        () => {
          setIsListening(false);
        }
      );
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!prompt.trim() || isSubmitting) return;

    setClarification(null);
    onTaskCreated(prompt.trim(), isListening ? 'voice' : 'text', (res) => {
      if (res && res.requiresClarification) {
        setClarification(res.clarificationQuestion);
      } else {
        setPrompt('');
      }
    });
  };

  const handlePromptChipClick = (sample) => {
    setPrompt(sample);
    setClarification(null);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-indigo-400" />
          <h2 className="text-lg font-semibold text-slate-100">AI Web Agent Instruction Console</h2>
        </div>
        <span className="text-xs font-mono text-slate-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
          NLU &bull; DAG Planning Active
        </span>
      </div>

      {/* Clarification Alert if ambiguous */}
      {clarification && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-400 text-sm flex items-start gap-3">
          <HelpCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-amber-300">Clarification Needed:</div>
            <div>{clarification}</div>
            <div className="text-xs text-amber-400/80 mt-1">
              Please refine your instruction with the missing parameters and submit again.
            </div>
          </div>
        </div>
      )}

      {/* Input Box */}
      <form onSubmit={handleSubmit} className="relative">
        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Enter natural language web instruction (e.g., 'Find the best smartphone under ₹20,000 and compare available products.') or click the microphone to speak..."
          className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 pr-24 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none transition"
        />

        <div className="absolute right-3 bottom-3 flex items-center gap-2">
          {/* Voice Mic Button */}
          <button
            type="button"
            onClick={handleVoiceToggle}
            title={isListening ? "Stop Listening" : "Speak Instruction"}
            className={`p-2.5 rounded-xl border transition flex items-center justify-center ${
              isListening
                ? 'bg-rose-500 text-white border-rose-400 animate-pulse'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white hover:bg-slate-700'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!prompt.trim() || isSubmitting}
            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition flex items-center justify-center"
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>

      {voiceNotice && (
        <div className="text-xs font-mono text-indigo-400 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
          <span>{voiceNotice}</span>
        </div>
      )}

      {/* Benchmark Example Prompts */}
      <div className="space-y-2 pt-2 border-t border-slate-800/60">
        <div className="text-xs uppercase font-mono text-slate-400 tracking-wider">
          Example Academic Research Prompts (Click to Load):
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {EXAMPLE_PROMPTS.map((ex, idx) => {
            const Icon = ex.icon;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handlePromptChipClick(ex.prompt)}
                className="flex items-center gap-2 text-left p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-800/50 transition group"
              >
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="overflow-hidden">
                  <div className="text-xs font-medium text-slate-200 group-hover:text-indigo-300 truncate">
                    {ex.label}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{ex.prompt}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
