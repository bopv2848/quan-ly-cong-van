import { z } from "zod";
import {
  AMENDMENT_TYPES,
  DELIVERY_MODES,
  OUTGOING_DOC_TYPES,
} from "@/constants/statuses";

export const contentJsonSchema = z.object({
  governing_body: z.string().trim().max(200).default("UBND XÃ TÂN HẢI"),
  school_name: z.string().trim().max(200).default("Trường THCS Tân Hải"),
  locality_name: z.string().trim().max(120).default("Tân Hải"),
  doc_title: z.string().trim().max(500).default(""),
  kinh_gui: z.string().trim().max(500).default(""),
  legal_bases: z.string().trim().max(3000).default(""),
  body_paragraphs: z.array(z.string().max(8000)).max(80).default([]),
  signer_title: z.string().trim().max(200).default("HIỆU TRƯỞNG"),
  signer_name: z.string().trim().max(150).default(""),
});

export const createOutgoingSchema = z.object({
  doc_type: z.enum([
    OUTGOING_DOC_TYPES.CONG_VAN,
    OUTGOING_DOC_TYPES.QUYET_DINH,
    OUTGOING_DOC_TYPES.BAO_CAO,
    OUTGOING_DOC_TYPES.KE_HOACH,
    OUTGOING_DOC_TYPES.THONG_BAO,
    OUTGOING_DOC_TYPES.TO_TRINH,
  ]),
  title_summary: z
    .string()
    .trim()
    .min(3, "Trích yếu nội dung tối thiểu 3 ký tự")
    .max(500),
  delivery_mode: z
    .enum([DELIVERY_MODES.GIAY, DELIVERY_MODES.DIEN_TU])
    .default(DELIVERY_MODES.GIAY),
  amendment_type: z
    .enum([
      AMENDMENT_TYPES.BINH_THUONG,
      AMENDMENT_TYPES.DINH_CHINH,
      AMENDMENT_TYPES.THAY_THE,
      AMENDMENT_TYPES.THU_HOI,
    ])
    .default(AMENDMENT_TYPES.BINH_THUONG),
  related_outgoing_id: z.string().uuid().optional().nullable(),
  linked_incoming_id: z.string().uuid().optional().nullable(),
  linked_task_id: z.string().uuid().optional().nullable(),
  content_reviewer_id: z.string().uuid().optional().nullable(),
  format_reviewer_id: z.string().uuid().optional().nullable(),
  approver_id: z.string().uuid().optional().nullable(),
  intended_recipients: z
    .array(z.string().trim().min(1).max(300))
    .max(50)
    .default(["Như trên;", "Lưu: VT."]),
  content_json: contentJsonSchema.optional(),
  draft_file_id: z.string().uuid().optional().nullable(),
  appendix_file_ids: z.array(z.string().uuid()).max(20).default([]),
});

export const patchOutgoingSchema = z.object({
  title_summary: z.string().trim().min(3).max(500).optional(),
  delivery_mode: z
    .enum([DELIVERY_MODES.GIAY, DELIVERY_MODES.DIEN_TU])
    .optional(),
  content_reviewer_id: z.string().uuid().optional().nullable(),
  format_reviewer_id: z.string().uuid().optional().nullable(),
  approver_id: z.string().uuid().optional().nullable(),
  intended_recipients: z
    .array(z.string().trim().min(1).max(300))
    .max(50)
    .optional(),
  content_json: contentJsonSchema.optional(),
  draft_file_id: z.string().uuid().optional().nullable(),
  appendix_file_ids: z.array(z.string().uuid()).max(20).optional(),
});
