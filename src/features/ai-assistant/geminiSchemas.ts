export const INCOMING_EXTRACTION_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    school_scope: { type: "STRING" },
    source_deadline_text: { type: "STRING", nullable: true },
    source_deadline_date: { type: "STRING", nullable: true },
    suggested_internal_deadline_date: { type: "STRING", nullable: true },
    requirements: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          detail: { type: "STRING" },
          page_ref: { type: "STRING" },
          section_ref: { type: "STRING" },
          needs_verification: { type: "BOOLEAN" },
        },
        required: [
          "title",
          "detail",
          "page_ref",
          "section_ref",
          "needs_verification",
        ],
      },
    },
    suggested_departments: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          department_code: { type: "STRING" },
          department_name: { type: "STRING" },
          role: { type: "STRING", enum: ["CHU_TRI", "PHOI_HOP"] },
          reason: { type: "STRING" },
        },
        required: ["department_code", "department_name", "role", "reason"],
      },
    },
    suggested_directive: { type: "STRING" },
    missing_appendix_suspected: { type: "BOOLEAN" },
    scan_quality_warning: { type: "STRING", nullable: true },
    warning_flags: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
  required: [
    "summary",
    "school_scope",
    "source_deadline_text",
    "source_deadline_date",
    "suggested_internal_deadline_date",
    "requirements",
    "suggested_departments",
    "suggested_directive",
    "missing_appendix_suspected",
    "scan_quality_warning",
    "warning_flags",
  ],
};

export const OUTGOING_REVIEW_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          category: { type: "STRING", enum: ["CONTENT", "FORMAT"] },
          location: { type: "STRING" },
          reason: { type: "STRING" },
          suggestion: { type: "STRING" },
        },
        required: ["category", "location", "reason", "suggestion"],
      },
    },
  },
  required: ["findings"],
};
