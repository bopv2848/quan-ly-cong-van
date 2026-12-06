import type {
  IncomingBookRow,
  OutgoingBookRow,
  TaskBookRow,
} from "@/services/export/excelBookService";

export function IncomingBookMobileCards({ rows }: { rows: IncomingBookRow[] }) {
  return (
    <div className="space-y-3 md:hidden print:hidden">
      {rows.map((row) => (
        <div
          key={row.stt}
          className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono font-bold text-brand-navy tabular-nums">
              #{row.stt} • Số đến: {row.incomingNumber}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-ink-primary">
              {row.statusLabel}
            </span>
          </div>
          <p className="mt-2 font-semibold text-ink-primary">
            <span className="text-brand-navy">{row.docTypeLabel}:</span>{" "}
            {row.summary}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-ink-muted">
            <p>
              <strong>Cơ quan:</strong> {row.issuingAgency}
            </p>
            <p>
              <strong>Ký hiệu:</strong> {row.officialSymbol}
            </p>
            <p>
              <strong>Ngày đến:</strong> {row.receivedAt}
            </p>
            <p>
              <strong>Hạn nguồn:</strong> {row.deadlineDate}
            </p>
            <p className="col-span-2">
              <strong>Đơn vị nhận:</strong> {row.assignedTarget}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function OutgoingBookMobileCards({ rows }: { rows: OutgoingBookRow[] }) {
  return (
    <div className="space-y-3 md:hidden print:hidden">
      {rows.map((row) => (
        <div
          key={row.stt}
          className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono font-bold text-brand-navy">
              #{row.stt} • {row.officialSymbol}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-ink-primary">
              {row.statusLabel}
            </span>
          </div>
          <p className="mt-2 font-semibold text-ink-primary">
            <span className="text-brand-sky">[{row.docTypeLabel}]</span>{" "}
            {row.titleSummary}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-ink-muted">
            <p>
              <strong>Ngày BH:</strong> {row.issuedDate}
            </p>
            <p>
              <strong>Người ký:</strong> {row.signerName}
            </p>
            <p className="col-span-2">
              <strong>Nơi nhận:</strong> {row.recipients}
            </p>
            <p className="col-span-2">
              <strong>Kênh phát hành:</strong> {row.deliveryAndChannel}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TaskBookMobileCards({ rows }: { rows: TaskBookRow[] }) {
  return (
    <div className="space-y-3 md:hidden print:hidden">
      {rows.map((row) => (
        <div
          key={row.stt}
          className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono font-bold text-brand-navy">
              #{row.stt} • {row.leadDepartment}
            </span>
            <span className="font-bold text-ink-primary">
              {row.timelinessLabel}
            </span>
          </div>
          <p className="mt-2 font-semibold text-ink-primary">{row.title}</p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-ink-muted">
            <p>
              <strong>Hạn nội bộ:</strong> {row.internalDeadline}
            </p>
            <p>
              <strong>Hạn nguồn:</strong> {row.externalDeadline}
            </p>
            <p>
              <strong>Trạng thái:</strong> {row.statusLabel}
            </p>
            <p>
              <strong>Phối hợp:</strong> {row.coordinatingDepartments}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
