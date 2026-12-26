import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBusinessAge(months: number): string {
  if (months < 12) {
    return `${months} mo`;
  }
  const years = Math.floor(months / 12);
  const remaining = months % 12;
  if (remaining === 0) {
    return years === 1 ? "1 yr" : `${years} yrs`;
  }
  return `${years}y ${remaining}m`;
}
