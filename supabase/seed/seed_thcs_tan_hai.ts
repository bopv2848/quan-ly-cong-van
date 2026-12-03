import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ROLE_CODES, type RoleCode } from "../../src/constants/roles";
import { OUTGOING_DOC_TYPES } from "../../src/constants/statuses";
import { buildDefaultContentJson } from "../../src/utils/nd30FormatRules";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function cleanTestRecords(admin: SupabaseClient) {
  const currentYear = new Date().getFullYear();

  const { data: testOutDocs } = await admin
    .from("outgoing_documents")
    .select("id, title_summary, official_symbol")
    .or("title_summary.ilike.Test kiểm thử%,title_summary.ilike.V/v test kiểm thử%");

  for (const doc of testOutDocs ?? []) {
    const { data: files } = await admin
      .from("document_files")
      .select("id, bucket_path")
      .eq("owner_entity_type", "outgoing_documents")
      .eq("owner_entity_id", doc.id);

    if (files && files.length > 0) {
      await admin.storage
        .from("private-documents")
        .remove(files.map((f) => f.bucket_path as string));
      await admin
        .from("document_files")
        .delete()
        .in(
          "id",
          files.map((f) => f.id as string)
        );
    }

    await admin.from("outgoing_documents").delete().eq("id", doc.id);
    console.log(
      `[clean-test] Đã xóa công văn đi nháp: ${doc.title_summary} (${doc.official_symbol ?? "chưa số"})`
    );
  }

  const { data: testIncDocs } = await admin
    .from("incoming_documents")
    .select("id, summary")
    .ilike("summary", "Test kiểm thử%");

  for (const doc of testIncDocs ?? []) {
    const { data: files } = await admin
      .from("document_files")
      .select("id, bucket_path")
      .eq("owner_entity_type", "incoming_documents")
      .eq("owner_entity_id", doc.id);

    if (files && files.length > 0) {
      await admin.storage
        .from("private-documents")
        .remove(files.map((f) => f.bucket_path as string));
      await admin
        .from("document_files")
        .delete()
        .in(
          "id",
          files.map((f) => f.id as string)
        );
    }
    await admin.from("incoming_documents").delete().eq("id", doc.id);
    console.log(`[clean-test] Đã xóa công văn đến nháp: ${doc.summary}`);
  }

  // Đồng bộ lại các bộ đếm số văn bản năm hiện tại
  const { data: counters } = await admin
    .from("document_number_counters")
    .select("id, counter_group_key")
    .eq("registry_year", currentYear);

  const [{ data: remIn }, { data: remOut }] = await Promise.all([
    admin
      .from("incoming_documents")
      .select("incoming_number")
      .eq("registry_year", currentYear)
      .not("incoming_number", "is", null),
    admin
      .from("outgoing_documents")
      .select("doc_type, official_number")
      .eq("registry_year", currentYear)
      .not("official_number", "is", null),
  ]);

  for (const counter of counters ?? []) {
    const key = counter.counter_group_key as string;
    let maxNum = 0;
    if (key === "SO_DEN") {
      maxNum = Math.max(
        0,
        ...(remIn ?? []).map((r) => Number(r.incoming_number ?? 0))
      );
    } else if (key === "HANH_CHINH_CHUNG") {
      maxNum = Math.max(
        0,
        ...(remOut ?? [])
          .filter((r) => r.doc_type !== "QUYET_DINH")
          .map((r) => Number(r.official_number ?? 0))
      );
    } else {
      maxNum = Math.max(
        0,
        ...(remOut ?? [])
          .filter((r) => r.doc_type === key)
          .map((r) => Number(r.official_number ?? 0))
      );
    }

    await admin
      .from("document_number_counters")
      .update({ last_number: maxNum })
      .eq("id", counter.id);
  }
  console.log("[clean-test] Đã đồng bộ lại bộ đếm số văn bản năm", currentYear);
}

interface DemoAccountSpec {
  email: string;
  fullName: string;
  positionTitle: string;
  roleCode: RoleCode;
  departmentCode: string | null;
  assignedDomain?: string;
  canViewBusinessDocs: boolean;
}

const DEMO_ACCOUNTS: DemoAccountSpec[] = [
  {
    email: "demo.hieutruong@thcstanhai.edu.vn",
    fullName: "Nguyễn Văn An (Hiệu trưởng mẫu)",
    positionTitle: "Hiệu trưởng",
    roleCode: ROLE_CODES.HIEU_TRUONG,
    departmentCode: "BGH",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.phohieutruong@thcstanhai.edu.vn",
    fullName: "Trần Thị Bình (PHT Chuyên môn)",
    positionTitle: "Phó Hiệu trưởng",
    roleCode: ROLE_CODES.PHO_HIEU_TRUONG,
    departmentCode: "BGH",
    assignedDomain: "Chuyên môn & Thi đua",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.vanthu@thcstanhai.edu.vn",
    fullName: "Lê Thị Cúc (Văn thư mẫu)",
    positionTitle: "Nhân viên Văn thư",
    roleCode: ROLE_CODES.VAN_THU,
    departmentCode: "VAN_THU",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.toantin@thcstanhai.edu.vn",
    fullName: "Phạm Minh Dũng (Tổ trưởng Toán - Tin)",
    positionTitle: "Tổ trưởng Tổ Toán - Tin",
    roleCode: ROLE_CODES.TO_TRUONG,
    departmentCode: "TO_TOAN_TIN",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.nguvan@thcstanhai.edu.vn",
    fullName: "Hoàng Thị Hoa (Tổ trưởng Ngữ Văn)",
    positionTitle: "Tổ trưởng Tổ Ngữ Văn",
    roleCode: ROLE_CODES.TO_TRUONG,
    departmentCode: "TO_NGU_VAN",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.liendoi@thcstanhai.edu.vn",
    fullName: "Võ Thanh Nam (Tổng phụ trách Đội)",
    positionTitle: "Tổng phụ trách Đội TNTP",
    roleCode: ROLE_CODES.DAU_MOI_DOI,
    departmentCode: "DOI_TNTP",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.doantn@thcstanhai.edu.vn",
    fullName: "Đặng Quốc Khánh (Bí thư Đoàn trường)",
    positionTitle: "Bí thư Chi đoàn giáo viên",
    roleCode: ROLE_CODES.DAU_MOI_DOAN,
    departmentCode: "DOAN_TN",
    canViewBusinessDocs: true,
  },
  {
    email: "demo.itadmin@thcstanhai.edu.vn",
    fullName: "Ngô Kỹ Thuật (IT Admin mẫu)",
    positionTitle: "Quản trị kỹ thuật hệ thống",
    roleCode: ROLE_CODES.ADMIN_KY_THUAT,
    departmentCode: null,
    canViewBusinessDocs: false,
  },
];

async function seedDemoData(admin: SupabaseClient) {
  const demoPassword = process.env.SEED_DEMO_PASSWORD?.trim() || "TanHai@2026";
  const { data: departments } = await admin
    .from("departments")
    .select("id, code, name");
  const deptByCode = new Map(
    (departments ?? []).map((d) => [d.code as string, d.id as string])
  );

  const { data: existingAuth } = await admin.auth.admin.listUsers({
    perPage: 200,
  });
  const authByEmail = new Map(
    (existingAuth?.users ?? []).map((u) => [
      (u.email ?? "").toLowerCase(),
      u.id,
    ])
  );

  const userIdByEmail = new Map<string, string>();

  for (const spec of DEMO_ACCOUNTS) {
    let uid = authByEmail.get(spec.email.toLowerCase());
    if (!uid) {
      const { data: created, error } = await admin.auth.admin.createUser({
        email: spec.email,
        password: demoPassword,
        email_confirm: true,
        app_metadata: { must_change_password: false },
      });
      if (error || !created.user) {
        throw new Error(`Không tạo được tài khoản ${spec.email}: ${error?.message}`);
      }
      uid = created.user.id;
    }

    userIdByEmail.set(spec.email, uid);

    await admin.from("users").upsert(
      {
        id: uid,
        email: spec.email,
        full_name: spec.fullName,
        position_title: spec.positionTitle,
        is_active: true,
        must_change_password: false,
      },
      { onConflict: "id" }
    );

    const deptId = spec.departmentCode
      ? deptByCode.get(spec.departmentCode) ?? null
      : null;

    const { data: existingRole } = await admin
      .from("user_role_assignments")
      .select("id")
      .eq("user_id", uid)
      .eq("role_code", spec.roleCode)
      .maybeSingle();

    if (!existingRole) {
      await admin.from("user_role_assignments").insert({
        user_id: uid,
        role_code: spec.roleCode,
        department_id: deptId,
        assigned_domain: spec.assignedDomain ?? null,
        can_view_business_docs: spec.canViewBusinessDocs,
        is_active: true,
      });
    }
  }

  const htId = userIdByEmail.get("demo.hieutruong@thcstanhai.edu.vn")!;
  const phtId = userIdByEmail.get("demo.phohieutruong@thcstanhai.edu.vn")!;
  const vtId = userIdByEmail.get("demo.vanthu@thcstanhai.edu.vn")!;
  const toanTinId = userIdByEmail.get("demo.toantin@thcstanhai.edu.vn")!;

  // 2. Tạo ủy quyền mẫu cho Phó Hiệu trưởng (nếu chưa có)
  const { data: existingDelegation } = await admin
    .from("delegations")
    .select("id")
    .eq("grantor_id", htId)
    .eq("grantee_id", phtId)
    .maybeSingle();

  if (!existingDelegation) {
    const validFrom = new Date().toISOString();
    const validUntil = new Date(
      Date.now() + 180 * 24 * 60 * 60 * 1000
    ).toISOString();

    await admin.from("delegations").insert([
      {
        grantor_id: htId,
        grantee_id: phtId,
        scope_type: "DUYET_CHI_DAO",
        domain_filter: "Chuyên môn & Thi đua",
        basis_document_number: "01/QĐ-THCSTH",
        valid_from: validFrom,
        valid_until: validUntil,
      },
      {
        grantor_id: htId,
        grantee_id: phtId,
        scope_type: "KY_THAY_VAN_BAN",
        domain_filter: "Chuyên môn & Thi đua",
        basis_document_number: "01/QĐ-THCSTH",
        valid_from: validFrom,
        valid_until: validUntil,
      },
    ]);
  }

  // 3. Tạo 1 công văn đến mẫu đã chuyển giao cho Tổ Toán - Tin & Liên đội
  const { data: existingDemoInc } = await admin
    .from("incoming_documents")
    .select("id")
    .eq("official_symbol", "45/KH-PGDĐT")
    .maybeSingle();

  let demoIncomingId = existingDemoInc?.id as string | undefined;
  if (!demoIncomingId) {
    const { data: seqNum } = await admin.rpc("allocate_incoming_number", {
      p_year: new Date().getFullYear(),
    });
    const deadlineDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const { data: inc } = await admin
      .from("incoming_documents")
      .insert({
        incoming_number: seqNum ?? 1,
        official_symbol: "45/KH-PGDĐT",
        issuing_agency: "Phòng Giáo dục và Đào tạo",
        issued_date: new Date().toISOString().slice(0, 10),
        doc_type: "KE_HOACH",
        summary:
          "Kế hoạch tổ chức Hội thi Tin học trẻ và Sinh hoạt dưới cờ chào mừng ngày 26/3",
        urgency_level: "THUONG",
        confidentiality_level: "THUONG",
        receive_channel: "EMAIL",
        source_deadline_text: `Hoàn thành báo cáo trước ngày ${deadlineDate.split("-").reverse().join("/")}`,
        source_deadline_date: deadlineDate,
        workflow_status: "DA_CHUYEN_GIAO",
        registered_by: vtId,
      })
      .select("id")
      .single();

    demoIncomingId = inc?.id as string | undefined;

    if (demoIncomingId) {
      const nowIso = new Date().toISOString();
      const { data: dir } = await admin
        .from("approval_directives")
        .insert({
          incoming_document_id: demoIncomingId,
          submitted_by: vtId,
          submitted_at: nowIso,
          approved_by: htId,
          approved_at: nowIso,
          directive_content:
            "Giao Tổ Toán - Tin chủ trì chuẩn bị đội tuyển Tin học trẻ; Liên đội phối hợp tổ chức tuyên truyền dưới cờ.",
          dispatched_at: nowIso,
          dispatched_by: htId,
        })
        .select("id")
        .single();

      if (dir) {
        await admin.from("tasks").insert({
          incoming_document_id: demoIncomingId,
          directive_id: dir.id,
          title: "Xây dựng danh sách và kế hoạch bồi dưỡng Hội thi Tin học trẻ",
          description:
            "Tổ Toán - Tin tuyển chọn học sinh, Liên đội phối hợp tuyên truyền trong giờ sinh hoạt dưới cờ.",
          lead_department_id: deptByCode.get("TO_TOAN_TIN")!,
          coordinating_department_ids: [deptByCode.get("DOI_TNTP")!],
          verifier_user_id: htId,
          external_deadline_date: deadlineDate,
          internal_deadline_date: new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000
          )
            .toISOString()
            .slice(0, 10),
          required_deliverable: "Báo cáo kế hoạch & danh sách học sinh dự thi",
          status: "DA_CHUYEN",
        });
      }
    }
  }

  // 4. Tạo 1 dự thảo báo cáo trả lời mẫu từ Tổ Toán - Tin
  if (demoIncomingId) {
    const { data: existingOut } = await admin
      .from("outgoing_documents")
      .select("id")
      .eq("linked_incoming_id", demoIncomingId)
      .maybeSingle();

    if (!existingOut) {
      const titleSummary =
        "Báo cáo kế hoạch bồi dưỡng đội tuyển Tin học trẻ Trường THCS Tân Hải";
      const content = buildDefaultContentJson({
        docType: OUTGOING_DOC_TYPES.BAO_CAO,
        governingBody: "UBND XÃ TÂN HẢI",
        schoolName: "Trường THCS Tân Hải",
        localityName: "Tân Hải",
        titleSummary,
      });
      content.kinh_gui = "Phòng Giáo dục và Đào tạo";
      content.body_paragraphs = [
        "Thực hiện Kế hoạch số 45/KH-PGDĐT, Trường THCS Tân Hải báo cáo phương án tổ chức ôn luyện đội tuyển Tin học trẻ như sau:",
        "Tổ Toán - Tin đã lựa chọn 04 học sinh khối 8, 9 tham gia bồi dưỡng; Liên đội phối hợp phát động phong trào trong tiết sinh hoạt dưới cờ.",
      ];
      content.signer_name = "Nguyễn Văn An";

      const { data: outDoc } = await admin
        .from("outgoing_documents")
        .insert({
          linked_incoming_id: demoIncomingId,
          doc_type: OUTGOING_DOC_TYPES.BAO_CAO,
          title_summary: titleSummary,
          intended_recipients: ["Phòng Giáo dục và Đào tạo;", "Lưu: VT."],
          delivery_mode: "GIAY",
          content_reviewer_id: phtId,
          format_reviewer_id: vtId,
          approver_id: htId,
          workflow_status: "CHO_DUYET",
          created_by: toanTinId,
        })
        .select("id")
        .single();

      if (outDoc) {
        const { data: ver } = await admin
          .from("outgoing_versions")
          .insert({
            outgoing_document_id: outDoc.id,
            version_number: 1,
            content_json: content,
            recipients_snapshot: ["Phòng Giáo dục và Đào tạo;", "Lưu: VT."],
            content_review_status: "PASSED",
            format_review_status: "PASSED",
            created_by: toanTinId,
          })
          .select("id")
          .single();

        if (ver) {
          await admin
            .from("outgoing_documents")
            .update({ current_version_id: ver.id })
            .eq("id", outDoc.id);
        }
      }
    }
  }

  console.log(
    `[seed:demo] Đã khởi tạo đủ 8 tài khoản mẫu (mật khẩu mặc định: ${demoPassword}) và dữ liệu mẫu Trường THCS Tân Hải.`
  );
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error(
      "Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong .env.local"
    );
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (process.argv.includes("--clean-test")) {
    await cleanTestRecords(admin);
  } else {
    await seedDemoData(admin);
  }
}

main().catch((err) => {
  console.error("[seed error]", err);
  process.exit(1);
});
