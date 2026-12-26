const AVATAR_COLORS = [
  "bg-emerald-600 text-white",
  "bg-sky-600 text-white",
  "bg-amber-600 text-white",
  "bg-rose-600 text-white",
  "bg-violet-600 text-white",
  "bg-teal-600 text-white",
  "bg-orange-600 text-white",
  "bg-indigo-600 text-white",
  "bg-pink-600 text-white",
  "bg-cyan-600 text-white",
];

const TEXT_COLORS = [
  "text-emerald-400",
  "text-sky-400",
  "text-amber-400",
  "text-rose-400",
  "text-violet-400",
  "text-teal-400",
  "text-orange-400",
  "text-indigo-400",
  "text-pink-400",
  "text-cyan-400",
];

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

export function getAvatarColor(seed: string): string {
  return AVATAR_COLORS[hashString(seed) % AVATAR_COLORS.length];
}

export function getSenderTextColor(seed: string): string {
  return TEXT_COLORS[hashString(seed) % TEXT_COLORS.length];
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
