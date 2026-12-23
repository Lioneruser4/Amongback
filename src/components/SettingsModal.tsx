import { Maximize, X } from 'lucide-react';
import type { ClientPreferences } from '../shared/types.ts';
import { enterLandscapeFullscreen } from '../utils/telegram.ts';

interface SettingsModalProps {
  prefs: ClientPreferences;
  onChange: (next: ClientPreferences) => void;
  onClose: () => void;
}

export function SettingsModal({ prefs, onChange, onClose }: SettingsModalProps) {
  const update = <K extends keyof ClientPreferences>(key: K, val: ClientPreferences[K]) => {
    const next = { ...prefs, [key]: val };
    onChange(next);
    try {
      localStorage.setItem('sk_prefs', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl bg-[#18140e] border border-amber-200/25 p-5 text-[#f3ecd8] shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold tracking-wide">Ayarlar</h2>
          <button
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          {/* Sensitivity */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-[#d6ccb2]">Ekran Hassasiyeti</span>
              <span className="font-mono-nums text-amber-300">{prefs.lookSensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.4}
              step={0.1}
              value={prefs.lookSensitivity}
              onChange={(e) => update('lookSensitivity', Number(e.target.value))}
              className="w-full accent-amber-400 h-7"
            />
          </div>

          {/* Graphics quality */}
          <div>
            <span className="block text-[#d6ccb2] mb-2">Grafik Kalitesi (Isınma/FPS Optimizasyonu)</span>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'low', label: 'Düşük' },
                { id: 'medium', label: 'Orta' },
                { id: 'high', label: 'Yüksek' },
              ] as const).map((q) => (
                <button
                  key={q.id}
                  onClick={() => update('graphicsQuality', q.id)}
                  className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                    prefs.graphicsQuality === q.id
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#282219] text-[#d6ccb2] hover:bg-[#352d21]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio sliders */}
          <div>
            <div className="flex justify-between mb-1">
              <span className="text-[#d6ccb2]">Ana Ses</span>
              <span className="font-mono-nums text-amber-300">{Math.round(prefs.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.masterVolume}
              onChange={(e) => update('masterVolume', Number(e.target.value))}
              className="w-full accent-amber-400 h-7"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-[#d6ccb2]">Ayak Sesi ve Efektler</span>
              <span className="font-mono-nums text-amber-300">{Math.round(prefs.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.sfxVolume}
              onChange={(e) => update('sfxVolume', Number(e.target.value))}
              className="w-full accent-amber-400 h-7"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="text-[#d6ccb2]">Mikrofon / Sesli Sohbet Sesi</span>
              <span className="font-mono-nums text-amber-300">{Math.round(prefs.voiceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={prefs.voiceVolume}
              onChange={(e) => update('voiceVolume', Number(e.target.value))}
              className="w-full accent-amber-400 h-7"
            />
          </div>

          {/* Toggles */}
          <div className="flex items-center justify-between py-1">
            <span className="text-[#d6ccb2]">Dikey Bakışı Ters Çevir (Invert Y)</span>
            <button
              onClick={() => update('invertY', !prefs.invertY)}
              className={`w-12 h-7 rounded-full transition-colors flex items-center px-1 ${
                prefs.invertY ? 'bg-amber-500 justify-end' : 'bg-white/15 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow" />
            </button>
          </div>

          <div className="flex items-center justify-between py-1">
            <span className="text-[#d6ccb2]">FPS Göstergesi</span>
            <button
              onClick={() => update('showFps', !prefs.showFps)}
              className={`w-12 h-7 rounded-full transition-colors flex items-center px-1 ${
                prefs.showFps ? 'bg-amber-500 justify-end' : 'bg-white/15 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow" />
            </button>
          </div>

          <button
            onClick={() => {
              enterLandscapeFullscreen();
              onClose();
            }}
            className="w-full h-11 rounded-lg bg-[#2b2419] hover:bg-[#3a3122] border border-amber-200/20 text-[#f3ecd8] font-medium text-xs flex items-center justify-center gap-2"
          >
            <Maximize className="w-4 h-4 text-amber-300" />
            <span>Tam Ekran / Yan Ekran Modu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
