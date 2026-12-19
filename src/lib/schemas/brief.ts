import { z } from "zod";

export const ItemStatusSchema = z.enum(["Confirmed", "Unclear", "Missing"]);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ItemCategorySchema = z.enum([
  "deliverable",
  "feature",
  "constraint",
  "date",
  "responsibility",
  "decision",
  "ambiguity",
  "scope_change",
]);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const ItemSourceSchema = z.enum(["QUOTE", "KB", "CLIENT", "USER"]);
export type ItemSource = z.infer<typeof ItemSourceSchema>;

export const ItemOriginSchema = z.enum([
  "llm_primary",
  "llm_failover",
  "rules",
  "human",
]);
export type ItemOrigin = z.infer<typeof ItemOriginSchema>;

export const ProjectTypeSchema = z.enum([
  "website",
  "mobile_app",
  "logo",
  "video",
  "general",
]);
export type ProjectType = z.infer<typeof ProjectTypeSchema>;

export const BriefStatusSchema = z.enum([
  "draft",
  "in_review",
  "awaiting_client",
  "client_approved",
  "approved_locked",
  "archived",
]);
export type BriefStatus = z.infer<typeof BriefStatusSchema>;

export const RiskLevelSchema = z.enum(["low", "medium", "high"]);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const ItemSchema = z.object({
  id: z.string().uuid().optional(),
  brief_id: z.string().uuid().optional(),
  status: ItemStatusSchema,
  category: ItemCategorySchema,
  label: z.string().min(1).max(500),
  quote: z.string().max(2000).default(""),
  start: z.number().int().min(0).nullable(),
  end: z.number().int().min(0).nullable(),
  source: ItemSourceSchema,
  origin: ItemOriginSchema,
  hint: z.string().max(1000).default(""),
  section_key: z.string().max(64).nullable().optional(),
  is_edited: z.boolean().optional().default(false),
  version: z.number().int().min(1).default(1),
  created_at: z.string().optional(),
});
export type BriefItem = z.infer<typeof ItemSchema>;

export const PossibleReadingSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  disclaimer: z.literal("Possible reading, not a fact"),
});
export type PossibleReading = z.infer<typeof PossibleReadingSchema>;

export const QuestionSchema = z.object({
  id: z.string().uuid().optional(),
  brief_id: z.string().uuid().optional(),
  item_id: z.string().uuid().nullable().optional(),
  question_text: z.string().min(1).max(1000),
  vague_term: z.string().max(100).nullable().optional(),
  priority_rank: z.number().int().min(1).default(1),
  decision_weight: z.number().min(0).max(5).default(1.0),
  possible_readings: z.array(PossibleReadingSchema).default([]),
  one_tap_options: z.array(z.string()).default([]),
  status: z.enum(["open", "answered", "contradiction", "dismissed"]).default("open"),
  created_at: z.string().optional(),
});
export type ClarificationQuestion = z.infer<typeof QuestionSchema>;

export const BriefLineSchema = z.object({
  id: z.string(),
  text: z.string(),
  item_id: z.string().nullable().optional(),
  source: ItemSourceSchema.or(z.literal("UNRESOLVED")),
  origin: ItemOriginSchema.or(z.literal("template")).optional(),
  quote: z.string().optional(),
  timestamp: z.string().optional(),
  edited_by_you: z.boolean().default(false),
});
export type BriefLine = z.infer<typeof BriefLineSchema>;

export const BriefSectionsSchema = z.object({
  overview: z.array(BriefLineSchema),
  objectives: z.array(BriefLineSchema),
  deliverables: z.array(BriefLineSchema),
  features: z.array(BriefLineSchema),
  constraints: z.array(BriefLineSchema),
  responsibilities: z.array(BriefLineSchema),
  timeline: z.array(BriefLineSchema),
  milestones: z.array(BriefLineSchema),
  unresolved_decisions: z.array(BriefLineSchema),
});
export type BriefSections = z.infer<typeof BriefSectionsSchema>;

export const ReviewRequestSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  text: z
    .string()
    .trim()
    .min(10, "Please enter at least 10 characters describing the project request.")
    .max(25000, "Request exceeds the 25,000 character safety limit."),
  project_type: z.enum(["auto", "website", "mobile_app", "logo", "video", "general"]).optional().default("auto"),
  template_id: z.string().min(1).max(100).optional(),
  persist: z.boolean().optional().default(true),
});

export const ThreadMessageSchema = z.object({
  index: z.number().int().min(1),
  speaker: z.string(),
  role: z.enum(["client", "developer", "unknown"]),
  timestamp_label: z.string().optional(),
  body: z.string(),
  start: z.number().int().min(0),
  end: z.number().int().min(0),
  body_start: z.number().int().min(0),
  body_end: z.number().int().min(0),
  is_quoted_reply: z.boolean(),
});

export const ThreadContradictionSchema = z.object({
  kind: z.enum(["numeric", "budget", "stack"]),
  earlier_turn: z.number().int().min(1),
  later_turn: z.number().int().min(1),
  earlier_speaker: z.string(),
  later_speaker: z.string(),
  earlier_value: z.string(),
  later_value: z.string(),
  question: z.string(),
  summary: z.string(),
});

export const ThreadAnalysisSchema = z.object({
  is_thread: z.boolean(),
  format: z.enum(["chat", "email", "single"]),
  message_count: z.number().int().min(1),
  speakers: z.array(z.string()),
  messages: z.array(ThreadMessageSchema),
  contradictions: z.array(ThreadContradictionSchema),
});

export const ReviewResultSchema = z.object({
  brief_id: z.string().uuid().optional(),
  title: z.string(),
  original_text: z.string(),
  project_type: ProjectTypeSchema,
  risk_score: z.number().int().min(0).max(100),
  risk_level: RiskLevelSchema,
  settled_count: z.number().int().min(0),
  total_decisions: z.number().int().min(0),
  items: z.array(ItemSchema),
  questions: z.array(QuestionSchema),
  brief_sections: BriefSectionsSchema,
  brief_text: z.string(),
  provider_used: ItemOriginSchema,
  redactions_count: z.number().int().min(0),
  skeptic_rejected_count: z.number().int().min(0).default(0),
  skeptic_downgraded_count: z.number().int().min(0).default(0),
  thread_analysis: ThreadAnalysisSchema.optional(),
  version: z.number().int().min(1).default(1),
});
export type ReviewResult = z.infer<typeof ReviewResultSchema>;

export const RealtimeEventSchema = z.object({
  brief_id: z.string().uuid(),
  event_type: z.enum([
    "brief.updated",
    "item.updated",
    "reply.created",
    "brief.approved",
    "milestone.updated",
    "share.revoked",
    "scope_shield.checked",
  ]),
  version: z.number().int().min(1),
});
export type RealtimeEvent = z.infer<typeof RealtimeEventSchema>;

export const ApiErrorSchema = z.object({
  error_code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ItemPatchSchema = z.object({
  label: z.string().trim().min(1).max(500).optional(),
  status: ItemStatusSchema.optional(),
  hint: z.string().max(1000).optional(),
  section_key: z.string().max(64).nullable().optional(),
  expected_version: z.number().int().min(1),
});

export const ShareCreateSchema = z.object({
  brief_id: z.string().uuid(),
  label: z.string().trim().min(1).max(100).optional().default("Client Review Link"),
  expires_in_days: z.number().int().min(1).max(90).default(14),
});

export const ClientReplySchema = z.object({
  code: z.string().min(10).max(200),
  question_id: z.string().uuid(),
  answer_text: z.string().trim().min(1).max(2000),
  selected_reading_id: z.string().max(100).optional(),
  client_label: z.string().trim().max(80).optional(),
  expected_version: z.number().int().min(1),
});

export const ApprovalSignatureSchema = z.object({
  signer_name: z.string().trim().min(1).max(100),
  method: z.enum(["drawn", "typed"]),
  typed_text: z.string().trim().max(100).optional(),
  drawn_data_url: z
    .string()
    .max(120000)
    .refine(
      (val) => val.startsWith("data:image/png;base64,"),
      "Signature image must be a valid PNG data URL."
    )
    .optional(),
  signed_at_utc: z.string().optional(),
  content_hash: z.string().max(128).optional(),
});
export type ApprovalSignature = z.infer<typeof ApprovalSignatureSchema>;

export const ApprovalSchema = z.object({
  actor: z.enum(["client", "developer"]),
  code: z.string().min(10).max(200).optional(),
  expected_version: z.number().int().min(1),
  signature: ApprovalSignatureSchema.optional(),
});

export const MilestoneCreateSchema = z.object({
  brief_id: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional().default(""),
  due_date: z.string().nullable().optional(),
  linked_item_ids: z.array(z.string().uuid()).default([]),
  expected_version: z.number().int().min(1),
});

export const MilestonePatchSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  due_date: z.string().nullable().optional(),
  status: z.enum(["todo", "in_progress", "awaiting_approval", "completed"]).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  developer_update: z.string().max(1000).optional(),
  expected_version: z.number().int().min(1),
});

export const ScopeShieldSchema = z.object({
  brief_id: z.string().uuid(),
  new_request_text: z.string().trim().min(10).max(15000),
  confirm_save: z.boolean().optional().default(false),
  change_request_note: z.string().trim().max(5000).optional(),
});

export const ScopeShieldStatusSchema = z.enum([
  "draft",
  "proposed",
  "accepted",
  "rejected",
]);
export type ScopeShieldStatus = z.infer<typeof ScopeShieldStatusSchema>;

export const ScopeShieldPatchSchema = z.object({
  status: z.enum(["proposed", "accepted", "rejected"]),
  change_request_note: z.string().trim().min(5).max(5000).optional(),
  code: z.string().min(10).max(200).optional(),
});

export const ProfileUpdateSchema = z.object({
  full_name: z.string().trim().min(1).max(80),
  company_name: z.string().trim().max(120).optional().default(""),
});

export const DeliveryVerifySchema = z.object({
  staging_url: z.string().trim().max(500).optional().default(""),
  delivery_notes: z.string().trim().min(10).max(10000),
});

export const PortalTranslateSchema = z.object({
  target_lang: z.enum(["en", "es", "fr", "de", "hi", "pt"]),
});

export const CustomChecklistDecisionSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(2).max(140),
  category: z.enum([
    "deliverable",
    "feature",
    "constraint",
    "date",
    "responsibility",
    "decision",
  ]),
  weight: z.number().min(0.5).max(5).default(2.0),
  keywords: z.array(z.string().trim().min(1).max(60)).min(1).max(12),
  question: z.string().trim().min(5).max(500),
  one_tap_options: z.array(z.string().trim().min(1).max(120)).max(6).default([]),
});
export type CustomChecklistDecision = z.infer<typeof CustomChecklistDecisionSchema>;

export const AgencyTemplateCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  base_project_type: ProjectTypeSchema.default("website"),
  description: z.string().trim().max(300).optional().default(""),
  decisions: z.array(CustomChecklistDecisionSchema).min(1).max(20),
});

export const NotificationPrefsSchema = z.object({
  gmail_enabled: z.boolean().default(true),
  recipient_email: z.string().trim().email("Enter a valid Gmail/email address.").or(z.literal("")),
  notify_on_reply: z.boolean().default(true),
  notify_on_contradiction: z.boolean().default(true),
  notify_on_approval: z.boolean().default(true),
  webhook_url: z.string().trim().max(500).optional().default(""),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefsSchema>;

export const AssistantChatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .max(12)
    .optional()
    .default([]),
  pathname: z.string().max(120).optional(),
});

