import { queryScopedBooksData } from "@/features/reports-books/booksQueryService";
import {
  generateExcelBookBuffer,
  type BookType,
} from "@/services/export/excelBookService";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

const ALLOWED_BOOKS = new Set<BookType>([
  "SO_DEN",
  "SO_DI",
  "THEO_DOI_NHIEM_VU",
]);

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const bookParam = (searchParams.get("book") ?? "SO_DEN") as BookType;
  if (!ALLOWED_BOOKS.has(bookParam)) {
    return apiError("Loại sổ cần xuất Excel không hợp lệ.", 400);
  }

  const yearParam = Number(
    searchParams.get("year") ?? new Date().getFullYear()
  );
  const year = Number.isInteger(yearParam)
    ? yearParam
    : new Date().getFullYear();
  const departmentId = searchParams.get("departmentId")?.trim() || undefined;
  if (departmentId && !isValidUuid(departmentId)) {
    return apiError("Mã bộ phận lọc không hợp lệ.", 400);
  }

  const admin = createSupabaseAdminClient();
  const data = await queryScopedBooksData({
    admin,
    ctx: auth.ctx,
    year,
    departmentId,
  });

  const rows =
    bookParam === "SO_DEN"
      ? data.incomingRows
      : bookParam === "SO_DI"
        ? data.outgoingRows
        : data.taskRows;

  const buffer = await generateExcelBookBuffer({
    bookType: bookParam,
    year,
    governingBody: data.settings.governingBody,
    schoolName: data.settings.schoolName,
    localityName: data.settings.localityName,
    rows,
  });

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "EXPORT_EXCEL_BOOK",
    entityType: "reports_books",
    metadata: {
      book: bookParam,
      year,
      row_count: rows.length,
    },
    ipAddress: extractRequestIp(request.headers),
  });

  const slug = `${bookParam.toLowerCase()}_${year}.xlsx`;
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${slug}"`,
      "Cache-Control": "no-store",
    },
  });
}
