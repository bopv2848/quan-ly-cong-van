import { formatDateVN, getTodayIsoVN } from "@/utils/dateVietnam";

export interface BookDatePreset {
  id: "THANG_NAY" | "QUY_HIEN_TAI" | "HOC_KY_1" | "HOC_KY_2";
  label: string;
  fromDate: string;
  toDate: string;
  rangeHint: string;
}

function pad2(num: number): string {
  return String(num).padStart(2, "0");
}

function makeIso(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Tạo 4 mốc lọc nhanh khoảng thời gian phục vụ tra cứu và xuất sổ Excel:
 * - Tháng này
 * - Quý hiện tại
 * - Học kỳ I (05/09 – 15/01 theo năm học hiện hành)
 * - Học kỳ II (16/01 – 31/05 theo năm học hiện hành)
 */
export function getBookDatePresets(todayIso?: string): BookDatePreset[] {
  const refIso =
    todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso) ? todayIso : getTodayIsoVN();
  const [yearStr, monthStr] = refIso.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);

  // Tháng này
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthFrom = makeIso(year, month, 1);
  const monthTo = makeIso(year, month, lastDayOfMonth);

  // Quý hiện tại
  const quarterStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
  const quarterEndMonth = quarterStartMonth + 2;
  const quarterLastDay = new Date(
    Date.UTC(year, quarterEndMonth, 0)
  ).getUTCDate();
  const quarterFrom = makeIso(year, quarterStartMonth, 1);
  const quarterTo = makeIso(year, quarterEndMonth, quarterLastDay);

  // Năm học Việt Nam: khai giảng từ tháng 9
  const schoolYearStart = month >= 9 ? year : year - 1;
  const hk1From = makeIso(schoolYearStart, 9, 5);
  const hk1To = makeIso(schoolYearStart + 1, 1, 15);
  const hk2From = makeIso(schoolYearStart + 1, 1, 16);
  const hk2To = makeIso(schoolYearStart + 1, 5, 31);

  return [
    {
      id: "THANG_NAY",
      label: "Tháng này",
      fromDate: monthFrom,
      toDate: monthTo,
      rangeHint: `${formatDateVN(monthFrom)} – ${formatDateVN(monthTo)}`,
    },
    {
      id: "QUY_HIEN_TAI",
      label: "Quý hiện tại",
      fromDate: quarterFrom,
      toDate: quarterTo,
      rangeHint: `${formatDateVN(quarterFrom)} – ${formatDateVN(quarterTo)}`,
    },
    {
      id: "HOC_KY_1",
      label: "Học kỳ I",
      fromDate: hk1From,
      toDate: hk1To,
      rangeHint: `${formatDateVN(hk1From)} – ${formatDateVN(hk1To)}`,
    },
    {
      id: "HOC_KY_2",
      label: "Học kỳ II",
      fromDate: hk2From,
      toDate: hk2To,
      rangeHint: `${formatDateVN(hk2From)} – ${formatDateVN(hk2To)}`,
    },
  ];
}
