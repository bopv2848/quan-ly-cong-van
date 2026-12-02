import { Send } from "lucide-react";
import { BusinessModulePlaceholder } from "@/components/common/BusinessModulePlaceholder";

export default function CongVanDiPage() {
  return (
    <BusinessModulePlaceholder
      title="Công văn đi"
      description="Soạn thảo theo 6 mẫu NĐ 30, rà soát nội dung/thể thức, quản lý phiên bản và phát hành tách luồng giấy – điện tử."
      stageLabel="Giai đoạn 3"
      plannedFeatures="Bao gồm: xuất DOCX/PDF chuẩn lề NĐ 30 (UBND XÃ TÂN HẢI / TRƯỜNG THCS TÂN HẢI), khóa phát hành phiên bản duyệt cũ khi sửa đổi, và cấp số nguyên tử 01–09 không trùng lặp."
      icon={<Send className="h-6 w-6" />}
    />
  );
}
