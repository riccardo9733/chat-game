// Palette deterministica ad alto contrasto stile Telegram Night
export const TELEGRAM_PLAYER_COLORS = [
  "#FF7A7A",
  "#FFB86C",
  "#A3E635",
  "#50FA7B",
  "#67E8F9",
  "#93C5FD",
  "#C4B5FD",
  "#F472B6",
] as const;

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getPlayerHexColor(seed: string): string {
  return TELEGRAM_PLAYER_COLORS[hashString(seed) % TELEGRAM_PLAYER_COLORS.length];
}

export function getAvatarStyle(seed: string): {
  backgroundColor: string;
  color: string;
} {
  return {
    backgroundColor: getPlayerHexColor(seed),
    color: "#0E1621",
  };
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
