import { formatInTimeZone } from "date-fns-tz";
import { URGENCY_LEVELS, type UrgencyLevel } from "@/constants/statuses";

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

export function getTodayIsoVN(): string {
  return formatInTimeZone(new Date(), VIETNAM_TIMEZONE, "yyyy-MM-dd");
}

/**
 * Tính mốc phải trình lãnh đạo theo Điều 23 Nghị định 30/2020/NĐ-CP:
 * - Khẩn / Thượng khẩn / Hỏa tốc: chậm nhất +2 giờ từ khi tiếp nhận.
 * - Văn bản thường: trong ngày hoặc chậm nhất 17:00 ngày làm việc tiếp theo (múi giờ UTC+7).
 */
export function calculateDuePresentAt(
  receivedAt: string | Date,
  urgencyLevel: UrgencyLevel,
  workingDays: number[] = [1, 2, 3, 4, 5]
): string {
  const received =
    typeof receivedAt === "string" ? new Date(receivedAt) : receivedAt;
  const base = Number.isNaN(received.getTime()) ? new Date() : received;

  if (urgencyLevel !== URGENCY_LEVELS.THUONG) {
    return new Date(base.getTime() + 2 * 60 * 60 * 1000).toISOString();
  }

  const activeDays = new Set(
    workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5]
  );

  // Cộng 7 tiếng để tính ngày/giờ theo UTC+7, tìm ngày làm việc kế tiếp
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const vnCursor = new Date(base.getTime() + vnOffsetMs);
  vnCursor.setUTCDate(vnCursor.getUTCDate() + 1);

  for (let i = 0; i < 10; i++) {
    const jsDay = vnCursor.getUTCDay(); // 0=Sun..6=Sat
    const isoDay = jsDay === 0 ? 7 : jsDay; // 1=Mon..7=Sun
    if (activeDays.has(isoDay)) {
      break;
    }
    vnCursor.setUTCDate(vnCursor.getUTCDate() + 1);
  }

  vnCursor.setUTCHours(17, 0, 0, 0);
  return new Date(vnCursor.getTime() - vnOffsetMs).toISOString();
}

export function isDateOverdueVN(dateStr: string | null | undefined): boolean {
  if (!dateStr) return false;
  const isoDay = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return false;
  return isoDay < getTodayIsoVN();
}

export function isDateDueSoonVN(
  dateStr: string | null | undefined,
  warningDays = 2
): boolean {
  if (!dateStr) return false;
  const isoDay = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return false;
  const todayIso = getTodayIsoVN();
  if (isoDay < todayIso) return false;

  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  const targetMs = new Date(`${isoDay}T00:00:00Z`).getTime();
  const diffDays = Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
  return diffDays >= 0 && diffDays <= warningDays;
}
