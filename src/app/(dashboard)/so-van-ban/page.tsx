import { BookOpen } from "lucide-react";
import { BusinessModulePlaceholder } from "@/components/common/BusinessModulePlaceholder";

export default function SoVanBanPage() {
  return (
    <BusinessModulePlaceholder
      title="Sổ văn bản và báo cáo"
      description="Tra cứu Sổ công văn đến, Sổ công văn đi, thống kê tỷ lệ hoàn thành đúng hạn và xuất Excel có khung ký nhận."
      stageLabel="Giai đoạn 4"
      plannedFeatures="Bao gồm: lọc theo năm/loại/trạng thái/bộ phận, xuất file .xlsx Sổ đến – Sổ đi – Bảng theo dõi chuẩn Phụ lục IV NĐ 30 và chế độ in sổ có khung ký nhận."
      icon={<BookOpen className="h-6 w-6" />}
    />
  );
}
