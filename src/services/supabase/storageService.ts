import { createSupabaseAdminClient } from "./admin";

export const PRIVATE_BUCKET_NAME = "private-documents";
export const SIGNED_URL_EXPIRES_SECONDS = 120;

export async function uploadPrivateDocumentBuffer(params: {
  bucketPath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.storage
    .from(PRIVATE_BUCKET_NAME)
    .upload(params.bucketPath, params.buffer, {
      contentType: params.contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Không thể lưu tệp vào kho riêng tư: ${error.message}`);
  }
}

export async function deletePrivateDocument(bucketPath: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  await admin.storage.from(PRIVATE_BUCKET_NAME).remove([bucketPath]);
}

export async function createPrivateSignedUrl(
  bucketPath: string,
  downloadFilename?: string
): Promise<string> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(PRIVATE_BUCKET_NAME)
    .createSignedUrl(bucketPath, SIGNED_URL_EXPIRES_SECONDS, {
      download: downloadFilename ?? false,
    });

  if (error || !data?.signedUrl) {
    throw new Error(
      `Không thể tạo liên kết truy cập tệp tạm thời: ${error?.message ?? "Lỗi không xác định"}`
    );
  }

  return data.signedUrl;
}

export async function createPrivateSignedUploadUrl(
  bucketPath: string
): Promise<{ signedUrl: string; token: string; path: string }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(PRIVATE_BUCKET_NAME)
    .createSignedUploadUrl(bucketPath);

  if (error || !data?.signedUrl || !data?.token) {
    throw new Error(
      `Không thể tạo liên kết tải tệp trực tiếp: ${error?.message ?? "Lỗi không xác định"}`
    );
  }

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path,
  };
}

export async function downloadPrivateDocumentBuffer(
  bucketPath: string
): Promise<Buffer> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(PRIVATE_BUCKET_NAME)
    .download(bucketPath);

  if (error || !data) {
    throw new Error(
      `Không thể đọc tệp từ kho riêng tư: ${error?.message ?? "Lỗi không xác định"}`
    );
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
