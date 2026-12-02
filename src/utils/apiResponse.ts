import { NextResponse } from "next/server";
import type { ApiFailure, ApiSuccess } from "@/types/domain.types";

export function apiOk<T>(data: T, status = 200): NextResponse<ApiSuccess<T>> {
  return NextResponse.json({ success: true, data }, { status });
}

export function apiError(
  error: string,
  status = 400,
  details?: unknown
): NextResponse<ApiFailure> {
  return NextResponse.json(
    {
      success: false,
      error,
      ...(details !== undefined ? { details } : {}),
    },
    { status }
  );
}
