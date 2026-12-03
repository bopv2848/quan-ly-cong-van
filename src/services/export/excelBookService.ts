import ExcelJS from "exceljs";
import { formatDateVN } from "@/utils/dateVietnam";

export type BookType = "SO_DEN" | "SO_DI" | "THEO_DOI_NHIEM_VU";

export interface IncomingBookRow {
  stt: number;
  receivedAt: string;
  incomingNumber: string;
  issuingAgency: string;
  officialSymbol: string;
  issuedDate: string;
  docTypeLabel: string;
  summary: string;
  assignedTarget: string;
  deadlineDate: string;
  statusLabel: string;
}

export interface OutgoingBookRow {
  stt: number;
  officialSymbol: string;
  issuedDate: string;
  docTypeLabel: string;
  titleSummary: string;
  signerName: string;
  recipients: string;
  deliveryAndChannel: string;
  statusLabel: string;
}

export interface TaskBookRow {
  stt: number;
  title: string;
  sourceDoc: string;
  leadDepartment: string;
  coordinatingDepartments: string;
  externalDeadline: string;
  internalDeadline: string;
  statusLabel: string;
  timelinessLabel: string;
}

const BOOK_TITLES: Record<BookType, string> = {
  SO_DEN: "SỔ ĐĂNG KÝ VĂN BẢN ĐẾN (PHỤ LỤC IV — NGHỊ ĐỊNH 30/2020/NĐ-CP)",
  SO_DI: "SỔ ĐĂNG KÝ VĂN BẢN ĐI (PHỤ LỤC IV — NGHỊ ĐỊNH 30/2020/NĐ-CP)",
  THEO_DOI_NHIEM_VU: "BẢNG THEO DÕI TIẾN ĐỘ THỰC HIỆN NHIỆM VỤ",
};

function applyBorder(cell: ExcelJS.Cell) {
  cell.border = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };
}

export async function generateExcelBookBuffer(params: {
  bookType: BookType;
  year: number;
  fromDate?: string;
  toDate?: string;
  governingBody: string;
  schoolName: string;
  localityName: string;
  rows: IncomingBookRow[] | OutgoingBookRow[] | TaskBookRow[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = params.schoolName;
  workbook.created = new Date();

  const sheetName =
    params.bookType === "SO_DEN"
      ? `So_den_${params.year}`
      : params.bookType === "SO_DI"
        ? `So_di_${params.year}`
        : `Nhiem_vu_${params.year}`;

  const sheet = workbook.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colSpecs: Record<BookType, Array<{ header: string; width: number }>> = {
    SO_DEN: [
      { header: "STT", width: 6 },
      { header: "Ngày đến", width: 14 },
      { header: "Số đến", width: 10 },
      { header: "Tác giả / Cơ quan gửi", width: 26 },
      { header: "Số, ký hiệu gốc", width: 18 },
      { header: "Ngày văn bản", width: 14 },
      { header: "Tên loại & Trích yếu nội dung", width: 42 },
      { header: "Đơn vị / Người nhận", width: 24 },
      { header: "Hạn giải quyết", width: 14 },
      { header: "Trạng thái", width: 18 },
    ],
    SO_DI: [
      { header: "STT", width: 6 },
      { header: "Số, ký hiệu văn bản", width: 20 },
      { header: "Ngày tháng ban hành", width: 16 },
      { header: "Loại văn bản", width: 16 },
      { header: "Trích yếu nội dung", width: 42 },
      { header: "Người ký", width: 22 },
      { header: "Nơi nhận", width: 28 },
      { header: "Kênh phát hành", width: 20 },
      { header: "Trạng thái", width: 18 },
    ],
    THEO_DOI_NHIEM_VU: [
      { header: "STT", width: 6 },
      { header: "Nội dung đầu việc", width: 34 },
      { header: "Công văn nguồn", width: 26 },
      { header: "Bộ phận chủ trì", width: 22 },
      { header: "Bộ phận phối hợp", width: 22 },
      { header: "Hạn nguồn", width: 14 },
      { header: "Hạn nội bộ", width: 14 },
      { header: "Trạng thái", width: 18 },
      { header: "Đánh giá tiến độ", width: 20 },
    ],
  };

  const specs = colSpecs[params.bookType];
  const lastColIndex = specs.length;

  specs.forEach((spec, idx) => {
    sheet.getColumn(idx + 1).width = spec.width;
  });

  // Tiêu đề đơn vị chuẩn NĐ 30
  sheet.mergeCells(1, 1, 1, 4);
  sheet.getCell(1, 1).value = params.governingBody.toUpperCase();
  sheet.getCell(1, 1).font = { name: "Times New Roman", size: 11 };

  sheet.mergeCells(1, 5, 1, lastColIndex);
  sheet.getCell(1, 5).value = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
  sheet.getCell(1, 5).font = { name: "Times New Roman", size: 11, bold: true };
  sheet.getCell(1, 5).alignment = { horizontal: "center" };

  sheet.mergeCells(2, 1, 2, 4);
  sheet.getCell(2, 1).value = params.schoolName.toUpperCase();
  sheet.getCell(2, 1).font = { name: "Times New Roman", size: 11, bold: true };

  sheet.mergeCells(2, 5, 2, lastColIndex);
  sheet.getCell(2, 5).value = "Độc lập - Tự do - Hạnh phúc";
  sheet.getCell(2, 5).font = { name: "Times New Roman", size: 11, bold: true };
  sheet.getCell(2, 5).alignment = { horizontal: "center" };

  const periodLabel =
    params.fromDate && params.toDate
      ? `TỪ ${formatDateVN(params.fromDate)} ĐẾN ${formatDateVN(params.toDate)}`
      : params.fromDate
        ? `TỪ NGÀY ${formatDateVN(params.fromDate)}`
        : params.toDate
          ? `ĐẾN NGÀY ${formatDateVN(params.toDate)}`
          : `NĂM ${params.year}`;

  sheet.mergeCells(4, 1, 4, lastColIndex);
  sheet.getCell(4, 1).value = `${BOOK_TITLES[params.bookType]} — ${periodLabel}`;
  sheet.getCell(4, 1).font = {
    name: "Times New Roman",
    size: 13,
    bold: true,
    color: { argb: "FF0C2D6B" },
  };
  sheet.getCell(4, 1).alignment = { horizontal: "center" };

  const headerRowIdx = 6;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.height = 28;
  specs.forEach((spec, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = spec.header;
    cell.font = {
      name: "Times New Roman",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0C2D6B" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    applyBorder(cell);
  });

  let currentRowIdx = headerRowIdx + 1;
  for (const row of params.rows) {
    const excelRow = sheet.getRow(currentRowIdx);
    const values: Array<string | number> =
      params.bookType === "SO_DEN"
        ? (() => {
            const r = row as IncomingBookRow;
            return [
              r.stt,
              r.receivedAt,
              r.incomingNumber,
              r.issuingAgency,
              r.officialSymbol,
              r.issuedDate,
              `${r.docTypeLabel}: ${r.summary}`,
              r.assignedTarget,
              r.deadlineDate,
              r.statusLabel,
            ];
          })()
        : params.bookType === "SO_DI"
          ? (() => {
              const r = row as OutgoingBookRow;
              return [
                r.stt,
                r.officialSymbol,
                r.issuedDate,
                r.docTypeLabel,
                r.titleSummary,
                r.signerName,
                r.recipients,
                r.deliveryAndChannel,
                r.statusLabel,
              ];
            })()
          : (() => {
              const r = row as TaskBookRow;
              return [
                r.stt,
                r.title,
                r.sourceDoc,
                r.leadDepartment,
                r.coordinatingDepartments,
                r.externalDeadline,
                r.internalDeadline,
                r.statusLabel,
                r.timelinessLabel,
              ];
            })();

    values.forEach((val, idx) => {
      const cell = excelRow.getCell(idx + 1);
      cell.value = val;
      cell.font = { name: "Times New Roman", size: 11 };
      cell.alignment = {
        horizontal: idx === 0 ? "center" : "left",
        vertical: "top",
        wrapText: true,
      };
      applyBorder(cell);
    });
    currentRowIdx++;
  }

  // Khung ký nhận cuối sổ chuẩn văn thư
  const signStartRow = currentRowIdx + 2;
  sheet.mergeCells(signStartRow, 1, signStartRow, 4);
  sheet.getCell(signStartRow, 1).value = "NGƯỜI LẬP SỔ (VĂN THƯ)";
  sheet.getCell(signStartRow, 1).font = {
    name: "Times New Roman",
    size: 11,
    bold: true,
  };
  sheet.getCell(signStartRow, 1).alignment = { horizontal: "center" };

  sheet.mergeCells(signStartRow, 5, signStartRow, lastColIndex);
  sheet.getCell(signStartRow, 5).value =
    `${params.localityName}, ngày ..... tháng ..... năm ${params.year}\nHIỆU TRƯỞNG XÁC NHẬN`;
  sheet.getCell(signStartRow, 5).font = {
    name: "Times New Roman",
    size: 11,
    bold: true,
  };
  sheet.getCell(signStartRow, 5).alignment = {
    horizontal: "center",
    wrapText: true,
  };
  sheet.getRow(signStartRow).height = 32;

  sheet.mergeCells(signStartRow + 4, 1, signStartRow + 4, 4);
  sheet.getCell(signStartRow + 4, 1).value = "(Ký, ghi rõ họ tên)";
  sheet.getCell(signStartRow + 4, 1).font = {
    name: "Times New Roman",
    size: 10,
    italic: true,
  };
  sheet.getCell(signStartRow + 4, 1).alignment = { horizontal: "center" };

  sheet.mergeCells(signStartRow + 4, 5, signStartRow + 4, lastColIndex);
  sheet.getCell(signStartRow + 4, 5).value = "(Ký tên, đóng dấu)";
  sheet.getCell(signStartRow + 4, 5).font = {
    name: "Times New Roman",
    size: 10,
    italic: true,
  };
  sheet.getCell(signStartRow + 4, 5).alignment = { horizontal: "center" };

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}
