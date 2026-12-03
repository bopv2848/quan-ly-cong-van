import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Cấp Số đến nguyên tử qua hàm RPC trên PostgreSQL (khóa hàng bộ đếm FOR UPDATE).
 * Tự động fallback về MAX + 1 nếu cơ sở dữ liệu chưa chạy migration 008.
 */
export async function allocateIncomingNumber(
  admin: SupabaseClient,
  registryYear: number
): Promise<number> {
  const { data, error } = await admin.rpc("allocate_incoming_number", {
    p_year: registryYear,
  });

  if (!error && typeof data === "number" && Number.isInteger(data)) {
    return data;
  }

  const missingRpc =
    error?.code === "42883" ||
    error?.code === "PGRST202" ||
    error?.message?.includes("allocate_incoming_number");

  if (!missingRpc && error) {
    throw new Error(`Không cấp được Số đến tự động: ${error.message}`);
  }

  const { data: maxRow, error: maxErr } = await admin
    .from("incoming_documents")
    .select("incoming_number")
    .eq("registry_year", registryYear)
    .not("incoming_number", "is", null)
    .order("incoming_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (maxErr) {
    throw new Error(`Không đọc được Số đến lớn nhất: ${maxErr.message}`);
  }

  return (maxRow?.incoming_number ?? 0) + 1;
}
