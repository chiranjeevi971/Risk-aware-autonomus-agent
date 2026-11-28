import React, { useState } from 'react';
import { Camera, Eye, Download, X, Layers, Image as ImageIcon } from 'lucide-react';

export default function ScreenshotGallery({ screenshots = [] }) {
  const [selectedImage, setSelectedImage] = useState(null);

  if (!screenshots || screenshots.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-slate-500 text-xs">
        <Camera className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
        No browser screenshots captured yet. Screenshots are captured automatically at key execution milestones.
      </div>
    );
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg space-y-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <Camera className="w-4 h-4 text-indigo-400" />
          Playwright Execution Screenshots ({screenshots.length})
        </h3>
        <span className="text-[11px] text-slate-400 font-mono">Real-time Visual DOM Evidence</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {screenshots.map((item, idx) => {
          const imgSrc = item.base64Data
            ? `data:image/jpeg;base64,${item.base64Data}`
            : item.url || item;
          const label = item.actionId || item.stepName || `Milestone #${idx + 1}`;

          return (
            <div
              key={idx}
              className="group relative bg-slate-950 border border-slate-800 rounded-lg overflow-hidden cursor-pointer hover:border-indigo-500 transition-all shadow"
              onClick={() => setSelectedImage({ src: imgSrc, label, timestamp: item.timestamp })}
            >
              <div className="aspect-video w-full bg-slate-900 overflow-hidden relative">
                <img
                  src={imgSrc}
                  alt={label}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <div className="p-1.5 bg-indigo-600 rounded-full text-white">
                    <Eye className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
              <div className="p-2 text-[11px] truncate font-medium text-slate-300 flex items-center justify-between">
                <span className="truncate">{label}</span>
                <span className="text-[10px] text-slate-500 font-mono">
                  {item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Lightbox Modal */}
      {selectedImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fade-in">
          <div className="relative max-w-5xl w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ImageIcon className="w-4 h-4 text-indigo-400" />
                <span>{selectedImage.label}</span>
                {selectedImage.timestamp && (
                  <span className="text-xs text-slate-400 font-normal">
                    • {new Date(selectedImage.timestamp).toLocaleTimeString()}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={selectedImage.src}
                  download={`screenshot-${selectedImage.label || 'execution'}.jpg`}
                  className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                  title="Download image"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setSelectedImage(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-2 bg-black flex items-center justify-center overflow-auto max-h-[80vh]">
              <img
                src={selectedImage.src}
                alt={selectedImage.label}
                className="max-w-full max-h-[75vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
