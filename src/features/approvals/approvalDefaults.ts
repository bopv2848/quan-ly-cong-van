import type { AiDepartmentSuggestion, Department } from "@/types/domain.types";

const DEPARTMENT_ALIASES: Record<string, string[]> = {
  DOI_TNTP: ["liên đội", "đội tntp"],
  DOAN_TN: ["đoàn thanh niên", "đoàn tn"],
  VAN_PHONG: ["tổ văn phòng", "văn phòng"],
  BGH: ["ban giám hiệu"],
  VAN_THU: ["văn thư"],
};

function findMatchingDepartment(
  departments: Department[],
  suggestion: AiDepartmentSuggestion
): Department | undefined {
  const targetCode = suggestion.department_code.trim().toUpperCase();
  if (targetCode) {
    const byCode = departments.find((d) => d.code.toUpperCase() === targetCode);
    if (byCode) return byCode;
  }

  const targetName = suggestion.department_name.trim().toLowerCase();
  if (!targetName) return undefined;

  return departments.find((d) => {
    const deptName = d.name.toLowerCase();
    if (
      deptName === targetName ||
      deptName.includes(targetName) ||
      targetName.includes(deptName)
    ) {
      return true;
    }
    const aliases = DEPARTMENT_ALIASES[d.code] ?? [];
    return aliases.some((alias) => targetName.includes(alias));
  });
}

/**
 * Gợi ý Bộ phận chủ trì ban đầu trên Phiếu duyệt chỉ đạo dựa theo tên bộ phận
 * xuất hiện sớm nhất trong nội dung Phiếu trình đề xuất.
 * Nếu không khớp tên bộ phận nào thì trả về chuỗi rỗng để Hiệu trưởng chủ động chọn.
 */
export function pickInitialLeadDepartmentId(
  departments: Department[],
  directiveText: string
): string {
  const normalized = directiveText.toLowerCase();
  if (!normalized.trim()) return "";

  let bestDeptId = "";
  let bestIndex = Number.POSITIVE_INFINITY;

  for (const dept of departments) {
    if (dept.type === "BGH" || dept.type === "VAN_THU") continue;
    const candidates = [
      dept.name.toLowerCase(),
      ...(DEPARTMENT_ALIASES[dept.code] ?? []),
    ];
    for (const alias of candidates) {
      if (!alias) continue;
      const idx = normalized.indexOf(alias);
      if (idx !== -1 && idx < bestIndex) {
        bestIndex = idx;
        bestDeptId = dept.id;
      }
    }
  }

  return bestDeptId;
}

/**
 * Tự động điền Bộ phận chủ trì & danh sách Bộ phận phối hợp ban đầu
 * từ kết quả gợi ý AI (chỉ khớp các bộ phận đang bật) và nội dung Phiếu trình.
 */
export function resolveInitialApprovalDepartments(
  departments: Department[],
  directiveText: string,
  aiSuggestions?: AiDepartmentSuggestion[] | null
): {
  leadDepartmentId: string;
  coordinatingIds: string[];
  fromAi: boolean;
} {
  let leadDepartmentId = "";

  for (const item of aiSuggestions ?? []) {
    if (item.role !== "CHU_TRI") continue;
    const dept = findMatchingDepartment(departments, item);
    if (dept && dept.type !== "BGH" && dept.type !== "VAN_THU") {
      leadDepartmentId = dept.id;
      break;
    }
  }

  if (!leadDepartmentId) {
    leadDepartmentId = pickInitialLeadDepartmentId(departments, directiveText);
  }

  const coordinatingIds: string[] = [];
  const seenCoord = new Set<string>();
  for (const item of aiSuggestions ?? []) {
    if (item.role !== "PHOI_HOP") continue;
    const dept = findMatchingDepartment(departments, item);
    if (!dept) continue;
    if (dept.id === leadDepartmentId || seenCoord.has(dept.id)) continue;
    seenCoord.add(dept.id);
    coordinatingIds.push(dept.id);
  }

  return {
    leadDepartmentId,
    coordinatingIds,
    fromAi: coordinatingIds.length > 0,
  };
}
