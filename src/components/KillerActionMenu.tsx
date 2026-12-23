import { Bell, Lock, Wind, X, ZapOff } from 'lucide-react';
import type { KillerSabotageAction } from '../shared/types.ts';

interface KillerActionMenuProps {
  lightsOn: boolean;
  doorLockSeconds: number;
  sabotageCd: number;
  lockCd: number;
  distractionCd: number;
  boostCd: number;
  onTrigger: (action: KillerSabotageAction) => void;
  onClose: () => void;
}

export function KillerActionMenu({
  lightsOn,
  doorLockSeconds,
  sabotageCd,
  lockCd,
  distractionCd,
  boostCd,
  onTrigger,
  onClose,
}: KillerActionMenuProps) {
  const actions: Array<{
    id: KillerSabotageAction;
    label: string;
    desc: string;
    icon: typeof ZapOff;
    cd: number;
    disabled: boolean;
  }> = [
    {
      id: 'lights_off',
      label: 'Işıkları Kapat',
      desc: 'Şarteli indirir (sadece Usta açabilir)',
      icon: ZapOff,
      cd: sabotageCd,
      disabled: !lightsOn || sabotageCd > 0,
    },
    {
      id: 'lock_doors',
      label: `Kapıları Kilitle (${doorLockSeconds} sn)`,
      desc: 'Tüm oda kapılarını geçici kilitler',
      icon: Lock,
      cd: lockCd,
      disabled: lockCd > 0,
    },
    {
      id: 'distraction',
      label: 'Alarm Çal',
      desc: 'Uzak bir odada dikkat dağıtıcı ses',
      icon: Bell,
      cd: distractionCd,
      disabled: distractionCd > 0,
    },
    {
      id: 'shadow_step',
      label: 'Sessiz Hız (6 sn)',
      desc: 'Ayak sesi kesilir, koşu hızlanır',
      icon: Wind,
      cd: boostCd,
      disabled: boostCd > 0,
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-xl bg-[#1b1111] border border-red-400/35 p-4 text-[#f3ecd8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-base font-bold tracking-wide text-red-200">
            Katil Eylemleri
          </h3>
          <button
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.id}
                disabled={a.disabled}
                onClick={() => {
                  onTrigger(a.id);
                  onClose();
                }}
                className={`p-3 rounded-lg border text-left flex items-center justify-between gap-3 transition-colors ${
                  a.disabled
                    ? 'bg-black/40 border-white/10 text-white/40'
                    : 'bg-red-950/55 border-red-400/35 hover:bg-red-900/60 text-red-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-red-500/20 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-red-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{a.label}</div>
                    <div className="text-xs text-red-100/65 truncate">{a.desc}</div>
                  </div>
                </div>
                {a.cd > 0 && (
                  <span className="font-mono-nums text-xs text-red-200 shrink-0">{a.cd}s</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
