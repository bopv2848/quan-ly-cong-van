"use client";

import { BookOpen, Download, Printer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DateInputVN } from "@/components/common/DateInputVN";
import { EmptyState } from "@/components/common/EmptyState";
import { formatDateVN } from "@/utils/dateVietnam";
import { getBookDatePresets } from "./bookDatePresets";
import type {
  BookType,
  IncomingBookRow,
  OutgoingBookRow,
  TaskBookRow,
} from "@/services/export/excelBookService";

interface BooksResponse {
  year: number;
  settings: {
    schoolName: string;
    governingBody: string;
    localityName: string;
  };
  departments: Array<{ id: string; name: string }>;
  incomingRows: IncomingBookRow[];
  outgoingRows: OutgoingBookRow[];
  taskRows: TaskBookRow[];
  summary: {
    incomingCount: number;
    outgoingCount: number;
    tasksTotal: number;
    tasksCompleted: number;
    tasksOnTime: number;
    tasksOverdue: number;
    onTimeRatePercent: number;
  };
  departmentStats: Array<{
    departmentName: string;
    total: number;
    completed: number;
    onTime: number;
    overdue: number;
  }>;
}

export function BooksWorkspace() {
  const currentYear = new Date().getFullYear();
  const [activeBook, setActiveBook] = useState<BookType>("SO_DEN");
  const [year, setYear] = useState(currentYear);
  const [departmentId, setDepartmentId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<BooksResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBooks = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) {
      toast.error("Từ ngày không được lớn hơn Đến ngày.");
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({ year: String(year) });
      if (departmentId) qs.set("departmentId", departmentId);
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);
      const res = await fetch(`/api/reports/books?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải được dữ liệu sổ văn bản.");
        return;
      }
      setData(json.data as BooksResponse);
    } catch {
      toast.error("Lỗi kết nối khi tải sổ văn bản.");
    } finally {
      setLoading(false);
    }
  }, [year, departmentId, fromDate, toDate]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const exportParams = new URLSearchParams({
    book: activeBook,
    year: String(year),
  });
  if (departmentId) exportParams.set("departmentId", departmentId);
  if (fromDate) exportParams.set("fromDate", fromDate);
  if (toDate) exportParams.set("toDate", toDate);
  const exportUrl = `/api/export/excel?${exportParams.toString()}`;
  const periodTitle =
    fromDate && toDate
      ? `TỪ ${formatDateVN(fromDate)} ĐẾN ${formatDateVN(toDate)}`
      : fromDate
        ? `TỪ NGÀY ${formatDateVN(fromDate)}`
        : toDate
          ? `ĐẾN NGÀY ${formatDateVN(toDate)}`
          : `NĂM ${data?.year ?? year}`;

  return (
    <div className="space-y-5">
      {/* Thống kê nhanh */}
      <div className="no-print grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Sổ công văn đến ({year})</p>
          <p className="mt-1 text-2xl font-bold text-brand-navy">
            {data?.summary.incomingCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Sổ công văn đi ({year})</p>
          <p className="mt-1 text-2xl font-bold text-brand-sky">
            {data?.summary.outgoingCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Tỷ lệ hoàn thành đúng hạn</p>
          <p className="mt-1 text-2xl font-bold text-brand-emerald">
            {data?.summary.onTimeRatePercent ?? 100}%
          </p>
          <p className="text-xs text-slate-500">
            {data?.summary.tasksOnTime ?? 0}/{data?.summary.tasksCompleted ?? 0} việc đã xong
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Nhiệm vụ đang quá hạn</p>
          <p className="mt-1 text-2xl font-bold text-brand-crimson">
            {data?.summary.tasksOverdue ?? 0}
          </p>
          <p className="text-xs text-slate-500">
            Tổng đầu việc: {data?.summary.tasksTotal ?? 0}
          </p>
        </div>
      </div>

      {/* Thanh điều khiển */}
      <div className="no-print space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "SO_DEN" as BookType, label: "Sổ công văn đến" },
            { id: "SO_DI" as BookType, label: "Sổ công văn đi" },
            { id: "THEO_DOI_NHIEM_VU" as BookType, label: "Bảng theo dõi nhiệm vụ" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveBook(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeBook === tab.id
                  ? "bg-brand-navy text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>

          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
          >
            <option value="">Tất cả bộ phận</option>
            {(data?.departments ?? []).map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="w-44">
              <DateInputVN
                value={fromDate}
                onChange={setFromDate}
                placeholder="Từ dd/mm/yyyy"
                ariaLabel="Lọc sổ từ ngày"
                className="py-1.5 text-xs"
              />
            </div>
            <span className="text-xs text-slate-400">–</span>
            <div className="w-44">
              <DateInputVN
                value={toDate}
                onChange={setToDate}
                placeholder="Đến dd/mm/yyyy"
                ariaLabel="Lọc sổ đến ngày"
                className="py-1.5 text-xs"
              />
            </div>
            {fromDate || toDate ? (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Xóa ngày
              </button>
            ) : null}
          </div>

          <a
            href={exportUrl}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-emerald px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Xuất Excel (.xlsx)</span>
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-navy/30 bg-white px-3.5 py-2 text-xs font-semibold text-brand-navy hover:bg-brand-navy/5"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>In sổ (có khung ký)</span>
          </button>
        </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
          <span className="text-xs font-medium text-slate-500">Lọc nhanh:</span>
          {getBookDatePresets().map((preset) => {
            const isSelected =
              fromDate === preset.fromDate && toDate === preset.toDate;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.rangeHint}
                onClick={() => {
                  if (isSelected) {
                    setFromDate("");
                    setToDate("");
                  } else {
                    setFromDate(preset.fromDate);
                    setToDate(preset.toDate);
                  }
                }}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                  isSelected
                    ? "border-brand-sky bg-brand-sky text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng dữ liệu sổ + Khung ký nhận */}
      {loading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải dữ liệu sổ văn bản...
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs print:border-none print:p-0 print:shadow-none">
          <div className="mb-4 hidden justify-between text-xs print:flex">
            <div className="text-center">
              <p className="uppercase">{data.settings.governingBody}</p>
              <p className="font-bold uppercase">{data.settings.schoolName}</p>
            </div>
            <div className="text-center">
              <p className="font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
              <p className="font-bold">Độc lập - Tự do - Hạnh phúc</p>
            </div>
          </div>

          <h2 className="mb-3 text-center text-sm font-bold text-brand-navy">
            {activeBook === "SO_DEN"
              ? `SỔ ĐĂNG KÝ VĂN BẢN ĐẾN — ${periodTitle}`
              : activeBook === "SO_DI"
                ? `SỔ ĐĂNG KÝ VĂN BẢN ĐI — ${periodTitle}`
                : `BẢNG THEO DÕI TIẾN ĐỘ NHIỆM VỤ — ${periodTitle}`}
          </h2>

          {activeBook === "SO_DEN" ? (
            data.incomingRows.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title="Chưa có dữ liệu Sổ công văn đến"
                description="Không có bản ghi nào khớp bộ lọc năm/bộ phận hiện tại."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                      <th className="px-2.5 py-2">STT</th>
                      <th className="px-2.5 py-2">Ngày đến</th>
                      <th className="px-2.5 py-2">Số đến</th>
                      <th className="px-2.5 py-2">Cơ quan gửi</th>
                      <th className="px-2.5 py-2">Số ký hiệu gốc</th>
                      <th className="px-2.5 py-2">Trích yếu</th>
                      <th className="px-2.5 py-2">Đơn vị nhận</th>
                      <th className="px-2.5 py-2">Hạn nguồn</th>
                      <th className="px-2.5 py-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.incomingRows.map((row) => (
                      <tr key={row.stt}>
                        <td className="px-2.5 py-2">{row.stt}</td>
                        <td className="px-2.5 py-2">{row.receivedAt}</td>
                        <td className="px-2.5 py-2 font-mono font-bold text-brand-navy">
                          {row.incomingNumber}
                        </td>
                        <td className="px-2.5 py-2">{row.issuingAgency}</td>
                        <td className="px-2.5 py-2">{row.officialSymbol}</td>
                        <td className="px-2.5 py-2">
                          <span className="font-semibold">{row.docTypeLabel}:</span>{" "}
                          {row.summary}
                        </td>
                        <td className="px-2.5 py-2">{row.assignedTarget}</td>
                        <td className="px-2.5 py-2">{row.deadlineDate}</td>
                        <td className="px-2.5 py-2">{row.statusLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : activeBook === "SO_DI" ? (
            data.outgoingRows.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title="Chưa có dữ liệu Sổ công văn đi"
                description="Không có bản ghi công văn đi nào trong năm đã chọn."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                      <th className="px-2.5 py-2">STT</th>
                      <th className="px-2.5 py-2">Số, ký hiệu</th>
                      <th className="px-2.5 py-2">Ngày ban hành</th>
                      <th className="px-2.5 py-2">Loại</th>
                      <th className="px-2.5 py-2">Trích yếu nội dung</th>
                      <th className="px-2.5 py-2">Người ký</th>
                      <th className="px-2.5 py-2">Nơi nhận</th>
                      <th className="px-2.5 py-2">Kênh phát hành</th>
                      <th className="px-2.5 py-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.outgoingRows.map((row) => (
                      <tr key={row.stt}>
                        <td className="px-2.5 py-2">{row.stt}</td>
                        <td className="px-2.5 py-2 font-mono font-bold text-brand-navy">
                          {row.officialSymbol}
                        </td>
                        <td className="px-2.5 py-2">{row.issuedDate}</td>
                        <td className="px-2.5 py-2">{row.docTypeLabel}</td>
                        <td className="px-2.5 py-2">{row.titleSummary}</td>
                        <td className="px-2.5 py-2">{row.signerName}</td>
                        <td className="px-2.5 py-2">{row.recipients}</td>
                        <td className="px-2.5 py-2">{row.deliveryAndChannel}</td>
                        <td className="px-2.5 py-2">{row.statusLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : data.taskRows.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title="Chưa có dữ liệu Bảng theo dõi nhiệm vụ"
              description="Chưa có đầu việc nào khớp bộ lọc hiện tại."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                    <th className="px-2.5 py-2">STT</th>
                    <th className="px-2.5 py-2">Đầu việc</th>
                    <th className="px-2.5 py-2">Bộ phận chủ trì</th>
                    <th className="px-2.5 py-2">Phối hợp</th>
                    <th className="px-2.5 py-2">Hạn nguồn</th>
                    <th className="px-2.5 py-2">Hạn nội bộ</th>
                    <th className="px-2.5 py-2">Trạng thái</th>
                    <th className="px-2.5 py-2">Tiến độ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.taskRows.map((row) => (
                    <tr key={row.stt}>
                      <td className="px-2.5 py-2">{row.stt}</td>
                      <td className="px-2.5 py-2 font-semibold">{row.title}</td>
                      <td className="px-2.5 py-2">{row.leadDepartment}</td>
                      <td className="px-2.5 py-2">{row.coordinatingDepartments}</td>
                      <td className="px-2.5 py-2">{row.externalDeadline}</td>
                      <td className="px-2.5 py-2">{row.internalDeadline}</td>
                      <td className="px-2.5 py-2">{row.statusLabel}</td>
                      <td className="px-2.5 py-2 font-semibold">{row.timelinessLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Khung ký nhận cuối sổ (cả bản xem & bản in) */}
          <div className="mt-8 grid grid-cols-2 gap-6 border-t border-slate-200 pt-6 text-center text-xs">
            <div>
              <p className="font-bold uppercase">NGƯỜI LẬP SỔ (VĂN THƯ)</p>
              <p className="mt-12 italic text-slate-500">(Ký, ghi rõ họ tên)</p>
            </div>
            <div>
              <p className="italic">
                {data.settings.localityName}, ngày ..... tháng ..... năm {data.year}
              </p>
              <p className="mt-1 font-bold uppercase">HIỆU TRƯỞNG XÁC NHẬN</p>
              <p className="mt-10 italic text-slate-500">(Ký tên, đóng dấu)</p>
            </div>
          </div>
        </div>
      )}

      {data && data.departmentStats.length > 0 ? (
        <div className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold text-brand-navy">
            Thống kê đúng hạn theo từng bộ phận / tổ chuyên môn
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Bộ phận</th>
                  <th className="px-3 py-2">Tổng việc</th>
                  <th className="px-3 py-2">Đã hoàn thành</th>
                  <th className="px-3 py-2">Đúng hạn</th>
                  <th className="px-3 py-2">Đang quá hạn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.departmentStats.map((stat) => (
                  <tr key={stat.departmentName}>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {stat.departmentName}
                    </td>
                    <td className="px-3 py-2">{stat.total}</td>
                    <td className="px-3 py-2">{stat.completed}</td>
                    <td className="px-3 py-2 font-semibold text-brand-emerald">
                      {stat.onTime}
                    </td>
                    <td className="px-3 py-2 font-semibold text-brand-crimson">
                      {stat.overdue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
