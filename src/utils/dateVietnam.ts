import { formatInTimeZone } from "date-fns-tz";

export const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

export function formatDateVN(
  dateInput: string | Date | null | undefined
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return formatInTimeZone(date, VIETNAM_TIMEZONE, "dd/MM/yyyy");
}

export function formatDateTimeVN(
  dateInput: string | Date | null | undefined
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return formatInTimeZone(date, VIETNAM_TIMEZONE, "dd/MM/yyyy HH:mm");
}

export function formatDocSequence(num: number): string {
  if (num < 10) return String(num).padStart(2, "0");
  return String(num);
}
