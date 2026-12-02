import { Inbox } from "lucide-react";
import { BusinessModulePlaceholder } from "@/components/common/BusinessModulePlaceholder";

export default function CongVanDenPage() {
  return (
    <BusinessModulePlaceholder
      title="Công văn đến"
      description="Tiếp nhận hàng đợi nhiều tệp, phát hiện nghi trùng SHA-256, rà soát 2 cột và theo dõi mốc trình Điều 23."
      stageLabel="Giai đoạn 2"
      plannedFeatures="Bao gồm: hàng đợi tải lên nhiều tệp PDF/DOCX/PNG/JPG, luồng Khẩn ưu tiên không chờ AI, chốt chặn 2 lớp văn bản Mật, Trợ lý AI trích xuất có dẫn chiếu trang và Phiếu trình thủ công."
      icon={<Inbox className="h-6 w-6" />}
    />
  );
}
