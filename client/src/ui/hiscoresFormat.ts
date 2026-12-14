import type { HiscoreRecord } from "@victorian/shared";

export function formatHiscoreTime(ms: number): string {
  const totalCs = Math.floor(Math.max(0, ms) / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function formatPlayers(record: HiscoreRecord): string {
  return record.players.join(" · ") || "—";
}