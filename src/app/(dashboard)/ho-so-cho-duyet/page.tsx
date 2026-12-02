import { ClipboardCheck } from "lucide-react";
import { BusinessModulePlaceholder } from "@/components/common/BusinessModulePlaceholder";

export default function HoSoChoDuyetPage() {
  return (
    <BusinessModulePlaceholder
      title="Hồ sơ chờ duyệt"
      description="Hàng chờ duyệt nhanh phiếu trình công văn đến và bản thảo công văn đi cho Hiệu trưởng / Phó Hiệu trưởng."
      stageLabel="Giai đoạn 2 & 3"
      plannedFeatures="Bao gồm: ưu tiên văn bản Khẩn, duyệt hoặc trả lại yêu cầu bổ sung kèm lý do, xác định người chủ trì – phối hợp – hạn nội bộ và thực hiện lệnh Chuyển giao."
      icon={<ClipboardCheck className="h-6 w-6" />}
    />
  );
}
