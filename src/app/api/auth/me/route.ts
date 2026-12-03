import { guardAuthenticated } from "@/services/security/routeAuth";
import { apiOk } from "@/utils/apiResponse";

export async function GET() {
  const auth = await guardAuthenticated({ allowPendingPasswordChange: true });
  if (!auth.ok) return auth.response;

  return apiOk(auth.ctx);
}
