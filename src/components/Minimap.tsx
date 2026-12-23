import { BREAKER_POS, MAP_HALF_D, MAP_HALF_W, ROOM_ZONES, TASK_SPOTS } from '../shared/mapData.ts';
import type { Role, TaskState } from '../shared/types.ts';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  role: Role;
  lightsOn: boolean;
  tasks: TaskState[];
}

export function Minimap({ playerX, playerZ, role, lightsOn, tasks }: MinimapProps) {
  const toPctX = (x: number) => ((x + MAP_HALF_W) / (MAP_HALF_W * 2)) * 100;
  const toPctZ = (z: number) => ((z + MAP_HALF_D) / (MAP_HALF_D * 2)) * 100;

  return (
    <div className="relative w-32 h-28 sm:w-40 sm:h-32 rounded-lg bg-[#14110b]/85 border border-amber-200/25 overflow-hidden pointer-events-none">
      {/* Rooms */}
      {ROOM_ZONES.filter((r) => r.id !== 'utility').map((r) => (
        <div
          key={r.id}
          style={{
            left: `${toPctX(r.minX)}%`,
            top: `${toPctZ(r.minZ)}%`,
            width: `${toPctX(r.maxX) - toPctX(r.minX)}%`,
            height: `${toPctZ(r.maxZ) - toPctZ(r.minZ)}%`,
          }}
          className="absolute bg-amber-100/10 border border-amber-200/20 flex items-center justify-center"
        >
          <span className="text-[7px] sm:text-[8px] text-amber-100/55 truncate px-0.5">
            {r.name.split(' ')[0]}
          </span>
        </div>
      ))}

      {/* Active task pins (visible to non-killers) */}
      {role !== 'killer' &&
        tasks
          .filter((t) => !t.completed)
          .map((t) => {
            const spot = TASK_SPOTS.find((s) => s.id === t.id);
            if (!spot) return null;
            return (
              <div
                key={t.id}
                style={{ left: `${toPctX(spot.x)}%`, top: `${toPctZ(spot.z)}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-amber-400"
              />
            );
          })}

      {/* Breaker marker (visible prominently to Usta when lights are off!) */}
      {(role === 'usta' || !lightsOn) && (
        <div
          style={{ left: `${toPctX(BREAKER_POS.x)}%`, top: `${toPctZ(BREAKER_POS.z)}%` }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-sm ${
            lightsOn ? 'bg-emerald-400' : 'bg-red-500 ring-2 ring-red-200'
          }`}
        />
      )}

      {/* Local player position */}
      <div
        style={{ left: `${toPctX(playerX)}%`, top: `${toPctZ(playerZ)}%` }}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white border border-black"
      />
    </div>
  );
}
