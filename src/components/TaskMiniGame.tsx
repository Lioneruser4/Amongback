import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { TaskKind } from '../shared/types.ts';

interface TaskMiniGameProps {
  label: string;
  roomName: string;
  kind: TaskKind;
  onComplete: () => void;
  onClose: () => void;
}

const WIRE_COLORS = [
  { id: 'red', label: 'Kırmızı', bg: 'bg-red-500', hex: '#ef4444' },
  { id: 'amber', label: 'Sarı', bg: 'bg-amber-400', hex: '#facc15' },
  { id: 'blue', label: 'Mavi', bg: 'bg-sky-500', hex: '#0ea5e9' },
  { id: 'green', label: 'Yeşil', bg: 'bg-emerald-500', hex: '#10b981' },
];

export function TaskMiniGame({ label, roomName, kind, onComplete, onClose }: TaskMiniGameProps) {
  // Wires mini-game
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [connected, setConnected] = useState<string[]>([]);
  const rightOrder = useMemo(() => {
    const arr = [...WIRE_COLORS];
    arr.sort(() => Math.random() - 0.5);
    return arr;
  }, []);

  // Pressure / Slider mini-game
  const [pressure, setPressure] = useState(20);
  const targetMin = 68;
  const targetMax = 80;

  // Tap cleanup / sorting mini-game
  const [itemsCleared, setItemsCleared] = useState<number[]>([]);

  const handleWireMatch = (colorId: string) => {
    if (!selectedLeft || connected.includes(colorId)) return;
    if (selectedLeft === colorId) {
      const next = [...connected, colorId];
      setConnected(next);
      setSelectedLeft(null);
      if (next.length === WIRE_COLORS.length) {
        setTimeout(onComplete, 220);
      }
    } else {
      setSelectedLeft(null);
    }
  };

  const handleTapItem = (idx: number) => {
    if (itemsCleared.includes(idx)) return;
    const next = [...itemsCleared, idx];
    setItemsCleared(next);
    if (next.length >= 6) {
      setTimeout(onComplete, 220);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-xl bg-[#1a1610] border border-amber-200/25 p-5 text-[#f3ecd8] shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-xs text-amber-300/80">{roomName}</p>
            <h2 className="font-display text-xl font-bold tracking-wide text-[#f7efd7]">{label}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#f3ecd8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {kind === 'wires' ? (
          <div>
            <p className="text-xs text-[#c7be9f] mb-4">
              Sol ve sağdaki aynı renkli kabloları eşleştirin ({connected.length}/{WIRE_COLORS.length}).
            </p>
            <div className="flex justify-between gap-8">
              <div className="flex flex-col gap-3 w-1/2">
                {WIRE_COLORS.map((w) => {
                  const done = connected.includes(w.id);
                  const active = selectedLeft === w.id;
                  return (
                    <button
                      key={w.id}
                      disabled={done}
                      onClick={() => setSelectedLeft(w.id)}
                      className={`h-11 rounded-lg px-3 flex items-center justify-between text-xs font-semibold transition-transform ${w.bg} text-black ${
                        active ? 'ring-2 ring-white scale-[1.02]' : ''
                      } ${done ? 'opacity-40' : ''}`}
                    >
                      <span>{w.label}</span>
                      {done && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-col gap-3 w-1/2">
                {rightOrder.map((w) => {
                  const done = connected.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      disabled={done}
                      onClick={() => handleWireMatch(w.id)}
                      className={`h-11 rounded-lg px-3 flex items-center justify-between text-xs font-semibold ${w.bg} text-black ${
                        done ? 'opacity-40' : 'hover:brightness-110'
                      }`}
                    >
                      <span>{w.label}</span>
                      {done && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : kind === 'pressure' || kind === 'console' ? (
          <div>
            <p className="text-xs text-[#c7be9f] mb-4">
              Sürgüyü yeşil güvenli aralığa ({targetMin}–{targetMax}) getirin ve onaylayın.
            </p>
            <div className="mb-4">
              <div className="relative h-6 rounded-lg bg-black/60 border border-white/15 overflow-hidden mb-3">
                <div
                  className="absolute top-0 bottom-0 bg-emerald-500/45 border-x border-emerald-300"
                  style={{ left: `${targetMin}%`, width: `${targetMax - targetMin}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-1.5 bg-amber-300 transition-all duration-75"
                  style={{ left: `${pressure}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pressure}
                onChange={(e) => setPressure(Number(e.target.value))}
                className="w-full accent-amber-400 h-8"
              />
              <div className="flex justify-between text-xs font-mono-nums text-[#c7be9f] mt-1">
                <span>0</span>
                <span className="text-amber-300 font-semibold">{pressure} PSI</span>
                <span>100</span>
              </div>
            </div>
            <button
              onClick={() => {
                if (pressure >= targetMin && pressure <= targetMax) {
                  onComplete();
                }
              }}
              disabled={pressure < targetMin || pressure > targetMax}
              className="w-full h-11 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-white/40 text-black font-semibold text-sm transition-colors"
            >
              Ayarları Onayla
            </button>
          </div>
        ) : (
          <div>
            <p className="text-xs text-[#c7be9f] mb-4">
              Tüm parçaları düzenlemek/temizlemek için üzerlerine dokunun ({itemsCleared.length}/6).
            </p>
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const done = itemsCleared.includes(idx);
                return (
                  <button
                    key={idx}
                    disabled={done}
                    onClick={() => handleTapItem(idx)}
                    className={`h-16 rounded-lg border flex flex-col items-center justify-center text-xs font-medium transition-transform active:scale-95 ${
                      done
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#2a241a] border-amber-200/25 text-amber-100 hover:bg-[#383022]'
                    }`}
                  >
                    {done ? (
                      <>
                        <Check className="w-5 h-5 mb-0.5" />
                        <span>Tamam</span>
                      </>
                    ) : (
                      <span>{kind === 'trash' ? 'Atık' : kind === 'books' ? 'Kitap' : kind === 'spill' ? 'Leke' : 'Parça'} {idx + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
