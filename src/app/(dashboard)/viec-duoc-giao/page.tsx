import { CheckSquare } from "lucide-react";
import { BusinessModulePlaceholder } from "@/components/common/BusinessModulePlaceholder";

export default function ViecDuocGiaoPage() {
  return (
    <BusinessModulePlaceholder
      title="Việc được giao"
      description="Nhận việc, cập nhật tiến độ, đề nghị gia hạn, nộp minh chứng và liên kết báo cáo trả lời cho các Tổ và Liên đội."
      stageLabel="Giai đoạn 2"
      plannedFeatures="Bao gồm: chỉ hiển thị nhiệm vụ và tệp sau khi có lệnh Chuyển giao của người có thẩm quyền; hỗ trợ vòng đời Đã chuyển → Xác nhận nhận → Đang làm → Gia hạn → Đã nộp → Hoàn thành."
      icon={<CheckSquare className="h-6 w-6" />}
    />
  );
}
