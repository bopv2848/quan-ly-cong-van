import { formatInTimeZone } from "date-fns-tz";
import { URGENCY_LEVELS, type UrgencyLevel } from "@/constants/statuses";

export const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

export function formatDateVN(
  dateInput: string | Date | null | undefined
): string {
  if (!dateInput) return "—";
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoMatch) {
      return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
  }
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return formatInTimeZone(date, VIETNAM_TIMEZONE, "dd/MM/yyyy");
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Chuyển chuỗi ngày tiếng Việt (dd/mm/yyyy, d/m/yyyy, dd-mm-yyyy, ddmmyyyy)
 * hoặc YYYY-MM-DD sang chuẩn ISO YYYY-MM-DD. Trả về null nếu ngày không hợp lệ.
 */
export function parseDateVNToIso(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const compactMatch = /^(\d{2})(\d{2})(\d{4})$/.exec(trimmed);
  if (compactMatch) {
    const day = Number(compactMatch[1]);
    const month = Number(compactMatch[2]);
    const year = Number(compactMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const vnMatch = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(trimmed);
  if (!vnMatch) return null;

  const day = Number(vnMatch[1]);
  const month = Number(vnMatch[2]);
  const year = Number(vnMatch[3]);
  if (!isValidCalendarDate(year, month, day)) return null;

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Hỗ trợ gõ/dán nhanh chuỗi 8 chữ số liên tiếp (30102026 -> 30/10/2026)
 * nhưng vẫn giữ nguyên quyền gõ dấu '/' thủ công hoặc xóa lùi Backspace.
 */
export function applyDateVNInputMask(nextRaw: string, prevRaw: string): string {
  const cleaned = nextRaw.replace(/[^\d\/-]/g, "");
  if (!cleaned) return "";

  if (/^\d{8}$/.test(cleaned)) {
    return `${cleaned.slice(0, 2)}/${cleaned.slice(2, 4)}/${cleaned.slice(4, 8)}`;
  }

  const isTypingForward = cleaned.length > prevRaw.length;
  if (!isTypingForward) {
    return cleaned.slice(0, 10);
  }

  const remainderAfterPrefix = cleaned.replace(/^(\d{2})\/(\d{2})\/?/, "");
  if (
    /[-\/]/.test(remainderAfterPrefix) &&
    /^\d{1,2}[\/-]\d{0,2}([\/-]\d{0,4})?$/.test(cleaned)
  ) {
    return cleaned.slice(0, 10);
  }

  const digits = cleaned.replace(/\D/g, "").slice(0, 8);
  if (digits.length >= 5) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  }
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

/**
 * Quy đổi Date / timestamp / YYYY-MM-DD sang ngày YYYY-MM-DD theo múi giờ Việt Nam (UTC+7).
 */
export function toVietnamIsoDate(
  dateInput: string | Date | null | undefined
): string | null {
  if (!dateInput) return null;
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return null;
  return formatInTimeZone(date, VIETNAM_TIMEZONE, "yyyy-MM-dd");
}

/**
 * Kiểm tra một ngày ISO (YYYY-MM-DD) có nằm trong khoảng [fromDate, toDate] hay không.
 */
export function isIsoDateInRange(
  isoDay: string | null | undefined,
  fromDate?: string,
  toDate?: string
): boolean {
  if (!fromDate && !toDate) return true;
  if (!isoDay) return false;
  if (fromDate && isoDay < fromDate) return false;
  if (toDate && isoDay > toDate) return false;
  return true;
}

/**
 * Chuyển mọi ngày định dạng ISO YYYY-MM-DD nằm lẫn trong đoạn văn bản tiếng Việt
 * sang chuẩn dd/mm/yyyy (VD: "trước ngày 2026-12-02." -> "trước ngày 02/12/2026.").
 */
export function formatIsoDatesInTextVN(
  text: string | null | undefined
): string {
  if (!text) return "";
  return text.replace(
    /(?<!-)\b(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b(?!-)/g,
    (match, y: string, m: string, d: string) => {
      const year = Number(y);
      const month = Number(m);
      const day = Number(d);
      if (!isValidCalendarDate(year, month, day)) return match;
      return `${d}/${m}/${y}`;
    }
  );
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
