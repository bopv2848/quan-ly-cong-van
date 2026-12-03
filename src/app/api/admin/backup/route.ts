import { z } from "zod";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { guardAdminAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { apiError, apiOk } from "@/utils/apiResponse";
import { getTodayIsoVN } from "@/utils/dateVietnam";
import { computeSha256Hex } from "@/utils/fileHash";

const verifyBackupSchema = z.object({
  schema_version: z.string().min(1),
  exported_at: z.string().min(1),
  scope: z.enum(["FULL_SCHOOL", "CONFIG_ONLY"]),
  sha256_checksum: z.string().length(64),
  tables: z.record(z.string(), z.array(z.unknown())),
});

export async function GET(request: Request) {
  const auth = await guardAdminAccess(true);
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  const includeBusiness = auth.ctx.canViewBusinessDocs;

  const [
    settingsRes,
    deptsRes,
    templatesRes,
    countersRes,
    usersRes,
    rolesRes,
    delegationsRes,
  ] = await Promise.all([
    admin.from("school_settings").select("*"),
    admin.from("departments").select("*").order("sort_order", { ascending: true }),
    admin.from("document_templates").select("*"),
    admin.from("document_number_counters").select("*"),
    admin.from("users").select("*"),
    admin.from("user_role_assignments").select("*"),
    admin.from("delegations").select("*"),
  ]);

  const tables: Record<string, unknown[]> = {
    school_settings: settingsRes.data ?? [],
    departments: deptsRes.data ?? [],
    document_templates: templatesRes.data ?? [],
    document_number_counters: countersRes.data ?? [],
    users: usersRes.data ?? [],
    user_role_assignments: rolesRes.data ?? [],
    delegations: delegationsRes.data ?? [],
  };

  if (includeBusiness) {
    const [incRes, dirRes, tasksRes, subRes, outRes, outVerRes, outDispRes] =
      await Promise.all([
        admin.from("incoming_documents").select("*"),
        admin.from("approval_directives").select("*"),
        admin.from("tasks").select("*"),
        admin.from("task_submissions").select("*"),
        admin.from("outgoing_documents").select("*"),
        admin.from("outgoing_versions").select("*"),
        admin.from("outgoing_dispatches").select("*"),
      ]);

    tables.incoming_documents = incRes.data ?? [];
    tables.approval_directives = dirRes.data ?? [];
    tables.tasks = tasksRes.data ?? [];
    tables.task_submissions = subRes.data ?? [];
    tables.outgoing_documents = outRes.data ?? [];
    tables.outgoing_versions = outVerRes.data ?? [];
    tables.outgoing_dispatches = outDispRes.data ?? [];
  }

  const serializedTables = JSON.stringify(tables);
  const checksum = computeSha256Hex(Buffer.from(serializedTables, "utf8"));
  const payload = {
    schema_version: "1.0",
    exported_at: new Date().toISOString(),
    exported_by: auth.ctx.user.email,
    scope: includeBusiness ? "FULL_SCHOOL" : "CONFIG_ONLY",
    sha256_checksum: checksum,
    tables,
  };

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "EXPORT_BACKUP_JSON",
    entityType: "system_backup",
    metadata: {
      scope: payload.scope,
      sha256_checksum: checksum,
      table_count: Object.keys(tables).length,
    },
    ipAddress: extractRequestIp(request.headers),
  });

  const filename = `backup-thcs-tan-hai-${getTodayIsoVN()}.json`;
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  const auth = await guardAdminAccess(true);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Tệp sao lưu không đúng định dạng JSON.", 400);
  }

  const parsed = verifyBackupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Cấu trúc tệp sao lưu không hợp lệ hoặc thiếu trường bắt buộc.",
      400,
      parsed.error.flatten()
    );
  }

  const expectedChecksum = computeSha256Hex(
    Buffer.from(JSON.stringify(parsed.data.tables), "utf8")
  );
  const checksumValid = expectedChecksum === parsed.data.sha256_checksum;
  const counts = Object.fromEntries(
    Object.entries(parsed.data.tables).map(([table, rows]) => [table, rows.length])
  );

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "VERIFY_BACKUP_RESTORE",
    entityType: "system_backup",
    metadata: {
      checksum_valid: checksumValid,
      scope: parsed.data.scope,
      counts,
    },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({
    checksumValid,
    schemaVersion: parsed.data.schema_version,
    exportedAt: parsed.data.exported_at,
    scope: parsed.data.scope,
    counts,
  });
}
