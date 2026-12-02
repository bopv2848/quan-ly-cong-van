import type { ReactNode } from "react";
import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { getCurrentUserContext } from "@/services/security/policyGuard";

interface BusinessModulePlaceholderProps {
  title: string;
  description: string;
  stageLabel: string;
  plannedFeatures: string;
  icon: ReactNode;
}

export async function BusinessModulePlaceholder({
  title,
  description,
  stageLabel,
  plannedFeatures,
  icon,
}: BusinessModulePlaceholderProps) {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader title={title} description={description} />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật (IT Admin) được tách biệt khỏi quyền xem nội dung công văn nghiệp vụ theo yêu cầu bảo mật (Nghiệm thu 1). Vui lòng liên hệ Hiệu trưởng để được cấp quyền nghiệp vụ nếu cần thiết." />
      </>
    );
  }

  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={icon}
        title={`Phân hệ sẵn sàng triển khai tại ${stageLabel}`}
        description={plannedFeatures}
      />
    </>
  );
}
