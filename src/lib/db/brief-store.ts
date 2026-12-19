import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createAdminSupabaseClient, isAdminConfigured } from "@/lib/supabase/admin";
import { isProductionDeployment } from "@/lib/auth/session";
import { broadcastBriefEvent } from "@/lib/supabase/realtime";
import {
  computeBriefContentHash,
  generateShareToken,
  hashToken,
} from "@/lib/security/crypto";
import { generateBriefFromVerifiedItems } from "@/lib/pipeline/brief-writer";
import { getChecklistForProjectType, splitSentenceSpans } from "@/lib/pipeline/rules-engine";
import {
  computeConceptEmbedding,
  fetchGeminiEmbedding256,
  formatPgVectorLiteral,
} from "@/lib/ml/semantic";
import { AppError } from "@/lib/db/errors";
import type { ScopeShieldResult } from "@/lib/pipeline/scope-shield";
import type {
  ApprovalSignature,
  BriefItem,
  BriefSections,
  BriefStatus,
  ClarificationQuestion,
  CustomChecklistDecision,
  ItemOrigin,
  NotificationPrefs,
  ProjectType,
  ReviewResult,
  RiskLevel,
  ScopeShieldStatus,
} from "@/lib/schemas/brief";

export interface DeveloperProfileRecord {
  id: string;
  email: string;
  full_name: string;
  company_name: string;
  created_at: string;
  updated_at: string;
}

export interface BriefRecord {
  id: string;
  user_id: string;
  title: string;
  original_text: string;
  project_type: ProjectType;
  status: BriefStatus;
  risk_score: number;
  risk_level: RiskLevel;
  settled_count: number;
  total_decisions: number;
  brief_sections: BriefSections;
  version: number;
  approved_version: number | null;
  client_approved_at: string | null;
  developer_approved_at: string | null;
  expires_at: string | null;
  provider_used?: ItemOrigin;
  redactions_count?: number;
  skeptic_rejected_count?: number;
  skeptic_downgraded_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ReplyRecord {
  id: string;
  brief_id: string;
  question_id: string;
  share_link_id: string | null;
  client_label: string;
  answer_text: string;
  selected_reading_id: string | null;
  is_contradiction: boolean;
  contradiction_note: string | null;
  created_item_id: string | null;
  created_at: string;
}

export interface MilestoneRecord {
  id: string;
  brief_id: string;
  title: string;
  description: string;
  due_date: string | null;
  status: "todo" | "in_progress" | "awaiting_approval" | "completed";
  progress: number;
  developer_update: string;
  client_approved: boolean;
  client_approved_at: string | null;
  linked_item_ids: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface VersionRecord {
  id: string;
  brief_id: string;
  version_number: number;
  summary: string;
  snapshot: {
    brief_sections: BriefSections;
    items: BriefItem[];
    questions: ClarificationQuestion[];
    content_hash?: string;
    client_signature?: ApprovalSignature;
    developer_signature?: ApprovalSignature;
  };
  approval_state: "draft" | "client_approved" | "locked_approved" | "superseded";
  created_by_type: "developer" | "client" | "agent" | "system";
  created_by_label: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  brief_id: string;
  actor_type: "developer" | "client" | "agent" | "system";
  actor_label: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_value: unknown;
  after_value: unknown;
  created_at: string;
}

export interface ShareLinkRecord {
  id: string;
  brief_id: string;
  created_by: string;
  code_hash: string;
  code_prefix: string;
  label: string;
  expires_at: string;
  revoked_at: string | null;
  last_accessed_at: string | null;
  created_at: string;
}

export interface ChangeRequestRecord {
  id: string;
  brief_id: string;
  signed_version_number: number;
  new_request_text: string;
  comparison_result: ScopeShieldResult;
  out_of_scope_count: number;
  modified_count: number;
  in_scope_count: number;
  change_request_note: string;
  status: ScopeShieldStatus;
  developer_confirmed_at: string | null;
  client_responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgencyTemplateRecord {
  id: string;
  user_id: string;
  name: string;
  base_project_type: ProjectType;
  description: string;
  decisions: CustomChecklistDecision[];
  created_at: string;
  updated_at: string;
}

export interface NotificationLogRecord {
  id: string;
  user_id: string;
  brief_id: string | null;
  event_type: string;
  recipient_email: string;
  subject: string;
  body_preview: string;
  delivery_status: "sent_smtp" | "sent_webhook" | "logged_ready" | "failed";
  delivery_method: string;
  gmail_compose_url: string;
  created_at: string;
}

export interface FullBriefWorkspace {
  brief: BriefRecord;
  items: Array<BriefItem & { id: string }>;
  questions: Array<ClarificationQuestion & { id: string }>;
  replies: ReplyRecord[];
  milestones: MilestoneRecord[];
  versions: VersionRecord[];
  audit_log: AuditLogRecord[];
  share_links: Array<Omit<ShareLinkRecord, "code_hash">>;
  change_requests: ChangeRequestRecord[];
}

interface LocalDbShape {
  profiles?: DeveloperProfileRecord[];
  briefs: BriefRecord[];
  items: Array<BriefItem & { id: string; brief_id: string }>;
  questions: Array<ClarificationQuestion & { id: string; brief_id: string }>;
  replies: ReplyRecord[];
  milestones: MilestoneRecord[];
  versions: VersionRecord[];
  audit_log: AuditLogRecord[];
  share_links: ShareLinkRecord[];
  change_requests?: ChangeRequestRecord[];
  agency_templates?: AgencyTemplateRecord[];
  notification_settings?: Array<NotificationPrefs & { user_id: string; updated_at: string }>;
  notification_logs?: NotificationLogRecord[];
}

const LOCAL_DB_PATH = path.resolve(
  process.cwd(),
  ".next",
  "briefready-local-db.json"
);

function assertLocalDbPermitted(): void {
  if (isProductionDeployment()) {
    throw new AppError(
      "CONFIG_ERROR",
      "Supabase database credentials are missing in production. Local JSON fallback is disabled.",
      503
    );
  }
}

function assertDbOk(
  error: { message?: string; code?: string } | null,
  context: string
): void {
  if (!error) return;
  console.error(`[brief-store] ${context}:`, error.code || "DB_ERROR");
  throw new AppError(
    "DB_ERROR",
    "A database operation failed. Please retry or verify database migrations.",
    500
  );
}

function emptyLocalDb(): LocalDbShape {
  return {
    profiles: [],
    briefs: [],
    items: [],
    questions: [],
    replies: [],
    milestones: [],
    versions: [],
    audit_log: [],
    share_links: [],
    change_requests: [],
    agency_templates: [],
    notification_settings: [],
    notification_logs: [],
  };
}

function readLocalDb(): LocalDbShape {
  assertLocalDbPermitted();
  try {
    if (!fs.existsSync(LOCAL_DB_PATH)) {
      return emptyLocalDb();
    }
    const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalDbShape;
    return {
      ...emptyLocalDb(),
      ...parsed,
      profiles: parsed.profiles || [],
      change_requests: parsed.change_requests || [],
      agency_templates: parsed.agency_templates || [],
      notification_settings: parsed.notification_settings || [],
      notification_logs: parsed.notification_logs || [],
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    return emptyLocalDb();
  }
}

function writeLocalDb(db: LocalDbShape): void {
  assertLocalDbPermitted();
  const dir = path.dirname(LOCAL_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function nowIso(): string {
  return new Date().toISOString();
}

function uuid(): string {
  return crypto.randomUUID();
}

function isBriefExpired(brief: { expires_at?: string | null }): boolean {
  if (!brief.expires_at) return false;
  return new Date(brief.expires_at).getTime() <= Date.now();
}

export function isUsingCloudDatabase(): boolean {
  return isAdminConfigured();
}

export async function getProfileForDeveloper(params: {
  userId: string;
  email: string;
  fullName: string;
}): Promise<DeveloperProfileRecord> {
  const admin = createAdminSupabaseClient();
  const timestamp = nowIso();

  if (admin) {
    const { data, error } = await admin
      .from("profiles")
      .select("*")
      .eq("id", params.userId)
      .maybeSingle();
    assertDbOk(error, "getProfile");
    if (data) {
      return {
        id: data.id,
        email: data.email || params.email,
        full_name: data.full_name || params.fullName,
        company_name: data.company_name || "",
        created_at: data.created_at,
        updated_at: data.updated_at,
      };
    }

    const inserted: DeveloperProfileRecord = {
      id: params.userId,
      email: params.email,
      full_name: params.fullName,
      company_name: "",
      created_at: timestamp,
      updated_at: timestamp,
    };
    const { error: upsertErr } = await admin
      .from("profiles")
      .upsert(inserted, { onConflict: "id" });
    assertDbOk(upsertErr, "upsertDefaultProfile");
    return inserted;
  }

  const db = readLocalDb();
  const existing = db.profiles?.find((p) => p.id === params.userId);
  if (existing) return existing;

  const created: DeveloperProfileRecord = {
    id: params.userId,
    email: params.email,
    full_name: params.fullName,
    company_name: "",
    created_at: timestamp,
    updated_at: timestamp,
  };
  db.profiles = [...(db.profiles || []), created];
  writeLocalDb(db);
  return created;
}

export async function updateProfileForDeveloper(params: {
  userId: string;
  email: string;
  fullName: string;
  companyName: string;
}): Promise<DeveloperProfileRecord> {
  const admin = createAdminSupabaseClient();
  const timestamp = nowIso();

  if (admin) {
    const { data, error } = await admin
      .from("profiles")
      .upsert(
        {
          id: params.userId,
          email: params.email,
          full_name: params.fullName,
          company_name: params.companyName,
          updated_at: timestamp,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    assertDbOk(error, "updateProfile");
    if (!data) throw new AppError("DB_ERROR", "Failed to save profile.", 500);
    return {
      id: data.id,
      email: data.email,
      full_name: data.full_name || params.fullName,
      company_name: data.company_name || "",
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  }

  const db = readLocalDb();
  const profiles = db.profiles || [];
  const idx = profiles.findIndex((p) => p.id === params.userId);
  const record: DeveloperProfileRecord = {
    id: params.userId,
    email: params.email,
    full_name: params.fullName,
    company_name: params.companyName,
    created_at: idx >= 0 ? profiles[idx].created_at : timestamp,
    updated_at: timestamp,
  };
  if (idx >= 0) profiles[idx] = record;
  else profiles.push(record);
  db.profiles = profiles;
  writeLocalDb(db);
  return record;
}

export async function createBriefFromReview(params: {
  userId: string;
  userEmail?: string;
  userFullName?: string;
  review: ReviewResult;
  expiresInDays?: number | null;
}): Promise<{ briefId: string; version: number }> {
  const { userId, userEmail, userFullName, review, expiresInDays } = params;
  const briefId = uuid();
  const createdAt = nowIso();
  const expiresAt =
    typeof expiresInDays === "number" && expiresInDays > 0
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const itemsWithIds = review.items.map((item) => ({
    ...item,
    id: uuid(),
    brief_id: briefId,
    created_at: createdAt,
  }));

  const questionsWithIds = review.questions.map((q) => ({
    ...q,
    id: uuid(),
    brief_id: briefId,
    created_at: createdAt,
  }));

  const checklist = getChecklistForProjectType(review.project_type);
  const { sections } = generateBriefFromVerifiedItems(
    itemsWithIds,
    checklist.display_name
  );

  const briefRecord: BriefRecord = {
    id: briefId,
    user_id: userId,
    title: review.title,
    original_text: review.original_text,
    project_type: review.project_type,
    status: "in_review",
    risk_score: review.risk_score,
    risk_level: review.risk_level,
    settled_count: review.settled_count,
    total_decisions: review.total_decisions,
    brief_sections: sections,
    version: 1,
    approved_version: null,
    client_approved_at: null,
    developer_approved_at: null,
    expires_at: expiresAt,
    provider_used: review.provider_used,
    redactions_count: review.redactions_count,
    skeptic_rejected_count: review.skeptic_rejected_count,
    skeptic_downgraded_count: review.skeptic_downgraded_count,
    created_at: createdAt,
    updated_at: createdAt,
  };

  const v1: VersionRecord = {
    id: uuid(),
    brief_id: briefId,
    version_number: 1,
    summary: `Initial analysis (${review.provider_used}) — ${itemsWithIds.filter((i) => i.status === "Confirmed").length} Confirmed, ${itemsWithIds.filter((i) => i.status === "Unclear").length} Unclear, ${itemsWithIds.filter((i) => i.status === "Missing").length} Missing.`,
    snapshot: {
      brief_sections: sections,
      items: itemsWithIds,
      questions: questionsWithIds,
    },
    approval_state: "draft",
    created_by_type: "agent",
    created_by_label: `Pipeline (${review.provider_used}) + Skeptic`,
    created_at: createdAt,
  };

  const auditEntries: AuditLogRecord[] = [
    {
      id: uuid(),
      brief_id: briefId,
      actor_type: "agent",
      actor_label: `Extractor (${review.provider_used}) & Skeptic`,
      action: "brief.created",
      entity_type: "brief",
      entity_id: briefId,
      before_value: null,
      after_value: {
        project_type: review.project_type,
        provider_used: review.provider_used,
        risk_score: review.risk_score,
        redactions_count: review.redactions_count,
        skeptic_rejected: review.skeptic_rejected_count,
        skeptic_downgraded: review.skeptic_downgraded_count,
      },
      created_at: createdAt,
    },
  ];

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error: profErr } = await admin.from("profiles").upsert(
      {
        id: userId,
        email: userEmail || "developer@briefready.local",
        full_name: userFullName || "Developer",
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
    assertDbOk(profErr, "createBrief:upsertProfile");

    const { error: briefErr } = await admin.from("briefs").insert({
      id: briefRecord.id,
      user_id: briefRecord.user_id,
      title: briefRecord.title,
      original_text: briefRecord.original_text,
      project_type: briefRecord.project_type,
      status: briefRecord.status,
      risk_score: briefRecord.risk_score,
      risk_level: briefRecord.risk_level,
      settled_count: briefRecord.settled_count,
      total_decisions: briefRecord.total_decisions,
      brief_sections: briefRecord.brief_sections,
      version: briefRecord.version,
      approved_version: briefRecord.approved_version,
      client_approved_at: briefRecord.client_approved_at,
      developer_approved_at: briefRecord.developer_approved_at,
      expires_at: briefRecord.expires_at,
      provider_used: briefRecord.provider_used,
      redactions_count: briefRecord.redactions_count,
      skeptic_rejected_count: briefRecord.skeptic_rejected_count,
      skeptic_downgraded_count: briefRecord.skeptic_downgraded_count,
      created_at: briefRecord.created_at,
      updated_at: briefRecord.updated_at,
    });
    assertDbOk(briefErr, "createBrief:insertBrief");

    try {
      if (itemsWithIds.length > 0) {
        const dbItems = itemsWithIds.map((i) => ({
          id: i.id,
          brief_id: briefId,
          status: i.status,
          category: i.category,
          label: i.label,
          quote: i.quote,
          start_offset: i.start,
          end_offset: i.end,
          source: i.source,
          origin: i.origin,
          hint: i.hint,
          section_key: i.section_key ?? null,
          is_edited: Boolean(i.is_edited),
          version: i.version,
          created_at: i.created_at,
        }));
        const { error: itemsErr } = await admin.from("items").insert(dbItems);
        assertDbOk(itemsErr, "createBrief:insertItems");
      }

      if (questionsWithIds.length > 0) {
        const { error: qErr } = await admin
          .from("questions")
          .insert(questionsWithIds);
        assertDbOk(qErr, "createBrief:insertQuestions");
      }

      const { error: vErr } = await admin.from("versions").insert(v1);
      assertDbOk(vErr, "createBrief:insertVersion");

      const { error: aErr } = await admin.from("audit_log").insert(auditEntries);
      assertDbOk(aErr, "createBrief:insertAudit");

      return { briefId, version: 1 };
    } catch (err) {
      // Rollback partial brief creation cleanly
      await admin.from("briefs").delete().eq("id", briefId);
      throw err;
    }
  }

  const db = readLocalDb();
  db.briefs.unshift(briefRecord);
  db.items.push(...itemsWithIds);
  db.questions.push(...questionsWithIds);
  db.versions.push(v1);
  db.audit_log.push(...auditEntries);
  writeLocalDb(db);

  return { briefId, version: 1 };
}

export async function listBriefsForDeveloper(userId: string): Promise<{
  briefs: BriefRecord[];
  openQuestionsCount: number;
  pendingMilestonesCount: number;
  completedMilestonesCount: number;
  recentAudit: AuditLogRecord[];
}> {
  const admin = createAdminSupabaseClient();
  if (admin) {
    const { data: rawBriefs, error: briefsErr } = await admin
      .from("briefs")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    assertDbOk(briefsErr, "listBriefs");

    const allBriefs = (rawBriefs || []) as BriefRecord[];
    const activeBriefs = allBriefs.filter((b) => !isBriefExpired(b));
    const expiredIds = allBriefs.filter((b) => isBriefExpired(b)).map((b) => b.id);
    if (expiredIds.length > 0) {
      await admin.from("briefs").delete().in("id", expiredIds);
    }

    const briefIds = activeBriefs.map((b) => b.id);
    let openQuestionsCount = 0;
    let pendingMilestonesCount = 0;
    let completedMilestonesCount = 0;
    let recentAudit: AuditLogRecord[] = [];

    if (briefIds.length > 0) {
      const [qRes, mRes, aRes] = await Promise.all([
        admin
          .from("questions")
          .select("id", { count: "exact", head: true })
          .in("brief_id", briefIds)
          .in("status", ["open", "contradiction"]),
        admin
          .from("milestones")
          .select("status, client_approved")
          .in("brief_id", briefIds),
        admin
          .from("audit_log")
          .select("*")
          .in("brief_id", briefIds)
          .order("created_at", { ascending: false })
          .limit(12),
      ]);

      assertDbOk(qRes.error, "listBriefs:questions");
      assertDbOk(mRes.error, "listBriefs:milestones");
      assertDbOk(aRes.error, "listBriefs:audit");

      openQuestionsCount = qRes.count ?? 0;
      const msRows = mRes.data || [];
      completedMilestonesCount = msRows.filter(
        (m) => m.status === "completed" || m.client_approved
      ).length;
      pendingMilestonesCount = msRows.length - completedMilestonesCount;
      recentAudit = (aRes.data || []) as AuditLogRecord[];
    }

    return {
      briefs: activeBriefs,
      openQuestionsCount,
      pendingMilestonesCount,
      completedMilestonesCount,
      recentAudit,
    };
  }

  const db = readLocalDb();
  const expiredIds = new Set(
    db.briefs.filter((b) => b.user_id === userId && isBriefExpired(b)).map((b) => b.id)
  );
  if (expiredIds.size > 0) {
    db.briefs = db.briefs.filter((b) => !expiredIds.has(b.id));
    db.items = db.items.filter((i) => !expiredIds.has(i.brief_id));
    db.questions = db.questions.filter((q) => !expiredIds.has(q.brief_id));
    db.replies = db.replies.filter((r) => !expiredIds.has(r.brief_id));
    db.milestones = db.milestones.filter((m) => !expiredIds.has(m.brief_id));
    db.versions = db.versions.filter((v) => !expiredIds.has(v.brief_id));
    db.audit_log = db.audit_log.filter((a) => !expiredIds.has(a.brief_id));
    db.share_links = db.share_links.filter((s) => !expiredIds.has(s.brief_id));
    db.change_requests = (db.change_requests || []).filter(
      (c) => !expiredIds.has(c.brief_id)
    );
    writeLocalDb(db);
  }

  const userBriefs = db.briefs
    .filter((b) => b.user_id === userId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const ids = new Set(userBriefs.map((b) => b.id));
  const openQuestionsCount = db.questions.filter(
    (q) => ids.has(q.brief_id) && (q.status === "open" || q.status === "contradiction")
  ).length;
  const msRows = db.milestones.filter((m) => ids.has(m.brief_id));
  const completedMilestonesCount = msRows.filter(
    (m) => m.status === "completed" || m.client_approved
  ).length;
  const pendingMilestonesCount = msRows.length - completedMilestonesCount;
  const recentAudit = db.audit_log
    .filter((a) => ids.has(a.brief_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 12);

  return {
    briefs: userBriefs,
    openQuestionsCount,
    pendingMilestonesCount,
    completedMilestonesCount,
    recentAudit,
  };
}

export async function getFullBriefWorkspace(
  briefId: string,
  userId?: string
): Promise<FullBriefWorkspace> {
  const admin = createAdminSupabaseClient();
  if (admin) {
    const { data: brief, error: briefErr } = await admin
      .from("briefs")
      .select("*")
      .eq("id", briefId)
      .maybeSingle();
    assertDbOk(briefErr, "getWorkspace:brief");

    if (!brief) {
      throw new AppError("NOT_FOUND", "Brief not found.", 404);
    }
    if (userId && brief.user_id !== userId) {
      throw new AppError("FORBIDDEN", "You do not have access to this brief.", 403);
    }
    if (isBriefExpired(brief)) {
      await admin.from("briefs").delete().eq("id", briefId);
      throw new AppError("NOT_FOUND", "This brief has expired and was removed.", 404);
    }

    const [
      itemsRes,
      questionsRes,
      repliesRes,
      milestonesRes,
      versionsRes,
      auditRes,
      shareLinksRes,
      changeReqRes,
    ] = await Promise.all([
      admin.from("items").select("*").eq("brief_id", briefId).order("created_at", { ascending: true }),
      admin.from("questions").select("*").eq("brief_id", briefId).order("priority_rank", { ascending: true }),
      admin.from("replies").select("*").eq("brief_id", briefId).order("created_at", { ascending: false }),
      admin.from("milestones").select("*, milestone_items(item_id)").eq("brief_id", briefId).order("created_at", { ascending: true }),
      admin.from("versions").select("*").eq("brief_id", briefId).order("version_number", { ascending: false }),
      admin.from("audit_log").select("*").eq("brief_id", briefId).order("created_at", { ascending: false }),
      admin.from("share_links").select("id, brief_id, created_by, code_prefix, label, expires_at, revoked_at, last_accessed_at, created_at").eq("brief_id", briefId).order("created_at", { ascending: false }),
      admin.from("scope_change_requests").select("*").eq("brief_id", briefId).order("created_at", { ascending: false }),
    ]);

    assertDbOk(itemsRes.error, "getWorkspace:items");
    assertDbOk(questionsRes.error, "getWorkspace:questions");
    assertDbOk(repliesRes.error, "getWorkspace:replies");
    assertDbOk(milestonesRes.error, "getWorkspace:milestones");
    assertDbOk(versionsRes.error, "getWorkspace:versions");
    assertDbOk(auditRes.error, "getWorkspace:audit");
    assertDbOk(shareLinksRes.error, "getWorkspace:share_links");
    // scope_change_requests may not exist if migration 002 hasn't been applied yet in an older DB
    const changeRequests = !changeReqRes.error && changeReqRes.data
      ? (changeReqRes.data as ChangeRequestRecord[])
      : [];

    const mappedItems = (itemsRes.data || []).map((row) => ({
      ...row,
      start: row.start_offset ?? null,
      end: row.end_offset ?? null,
    }));

    const mappedMilestones = (milestonesRes.data || []).map((m) => ({
      ...m,
      linked_item_ids: Array.isArray(m.milestone_items)
        ? m.milestone_items.map((mi: { item_id: string }) => mi.item_id)
        : [],
    }));

    return {
      brief: brief as BriefRecord,
      items: mappedItems,
      questions: (questionsRes.data || []) as Array<ClarificationQuestion & { id: string }>,
      replies: (repliesRes.data || []) as ReplyRecord[],
      milestones: mappedMilestones as MilestoneRecord[],
      versions: (versionsRes.data || []) as VersionRecord[],
      audit_log: (auditRes.data || []) as AuditLogRecord[],
      share_links: (shareLinksRes.data || []) as Array<Omit<ShareLinkRecord, "code_hash">>,
      change_requests: changeRequests,
    };
  }

  const db = readLocalDb();
  const brief = db.briefs.find((b) => b.id === briefId);
  if (!brief) {
    throw new AppError("NOT_FOUND", "Brief not found.", 404);
  }
  if (userId && brief.user_id !== userId) {
    throw new AppError("FORBIDDEN", "You do not have access to this brief.", 403);
  }
  if (isBriefExpired(brief)) {
    throw new AppError("NOT_FOUND", "This brief has expired and was removed.", 404);
  }

  return {
    brief,
    items: db.items.filter((i) => i.brief_id === briefId),
    questions: db.questions
      .filter((q) => q.brief_id === briefId)
      .sort((a, b) => a.priority_rank - b.priority_rank),
    replies: db.replies
      .filter((r) => r.brief_id === briefId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    milestones: db.milestones.filter((m) => m.brief_id === briefId),
    versions: db.versions
      .filter((v) => v.brief_id === briefId)
      .sort((a, b) => b.version_number - a.version_number),
    audit_log: db.audit_log
      .filter((a) => a.brief_id === briefId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    share_links: db.share_links
      .filter((s) => s.brief_id === briefId)
      .map(({ code_hash: _ignored, ...rest }) => rest),
    change_requests: (db.change_requests || [])
      .filter((c) => c.brief_id === briefId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

/**
 * Atomically checks and bumps the brief version in PostgreSQL using WHERE id = $1 AND version = $2.
 * Rejects concurrent stale writes with HTTP 409 STALE_WRITE.
 */
async function atomicUpdateBriefInSupabase(params: {
  briefId: string;
  expectedVersion: number;
  fields: Record<string, unknown>;
}): Promise<BriefRecord> {
  const admin = createAdminSupabaseClient();
  if (!admin) throw new AppError("DB_ERROR", "Supabase not configured", 500);

  const { data: updated, error } = await admin
    .from("briefs")
    .update({
      ...params.fields,
      version: params.expectedVersion + 1,
    })
    .eq("id", params.briefId)
    .eq("version", params.expectedVersion)
    .select("*")
    .maybeSingle();

  assertDbOk(error, "atomicUpdateBrief");
  if (!updated) {
    const { data: current } = await admin
      .from("briefs")
      .select("version")
      .eq("id", params.briefId)
      .maybeSingle();
    throw new AppError(
      "STALE_WRITE",
      "The brief was modified elsewhere. Please refresh and retry.",
      409,
      {
        expected_version: params.expectedVersion,
        current_version: current?.version ?? null,
      }
    );
  }
  return updated as BriefRecord;
}

export async function updateItemAsDeveloper(params: {
  itemId: string;
  userId: string;
  expectedVersion: number;
  patch: {
    label?: string;
    status?: "Confirmed" | "Unclear" | "Missing";
    hint?: string;
    section_key?: string | null;
  };
}): Promise<{ item: BriefItem & { id: string }; briefVersion: number }> {
  const { itemId, userId, expectedVersion, patch } = params;
  const admin = createAdminSupabaseClient();
  const timestamp = nowIso();

  if (admin) {
    const { data: existingItem, error: findErr } = await admin
      .from("items")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();
    assertDbOk(findErr, "updateItem:find");

    if (!existingItem) {
      throw new AppError("NOT_FOUND", "Item not found.", 404);
    }

    const ws = await getFullBriefWorkspace(existingItem.brief_id, userId);
    if (ws.brief.version !== expectedVersion) {
      throw new AppError(
        "STALE_WRITE",
        "The brief was modified elsewhere. Please refresh and retry.",
        409,
        { expected_version: expectedVersion, current_version: ws.brief.version }
      );
    }

    const updatedFields = {
      label: patch.label ?? existingItem.label,
      status: patch.status ?? existingItem.status,
      hint: patch.hint ?? existingItem.hint,
      section_key:
        patch.section_key !== undefined
          ? patch.section_key
          : existingItem.section_key,
      source: "USER" as const,
      origin: "human" as const,
      is_edited: true,
      version: existingItem.version + 1,
      updated_at: timestamp,
    };

    const updatedItemsList = ws.items.map((i) =>
      i.id === itemId
        ? {
            ...i,
            ...updatedFields,
          }
        : i
    );

    const checklist = getChecklistForProjectType(ws.brief.project_type);
    const { sections } = generateBriefFromVerifiedItems(
      updatedItemsList,
      checklist.display_name
    );

    const wasLocked = ws.brief.status === "approved_locked";
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId: ws.brief.id,
      expectedVersion,
      fields: {
        brief_sections: sections,
        status: wasLocked ? "in_review" : ws.brief.status,
        approved_version: wasLocked ? null : ws.brief.approved_version,
        client_approved_at: wasLocked ? null : ws.brief.client_approved_at,
        developer_approved_at: wasLocked ? null : ws.brief.developer_approved_at,
        updated_at: timestamp,
      },
    });

    const { data: updatedItem, error: itemErr } = await admin
      .from("items")
      .update(updatedFields)
      .eq("id", itemId)
      .select("*")
      .single();
    assertDbOk(itemErr, "updateItem:update");

    const nextVersion = updatedBrief.version;
    const { error: verErr } = await admin.from("versions").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      version_number: nextVersion,
      summary: `Developer edited item "${updatedFields.label}" (tagged USER)${wasLocked ? " — superseded locked approval" : ""}`,
      snapshot: {
        brief_sections: sections,
        items: updatedItemsList,
        questions: ws.questions,
      },
      approval_state: "draft",
      created_by_type: "developer",
      created_by_label: "Developer (USER edit)",
      created_at: timestamp,
    });
    assertDbOk(verErr, "updateItem:version");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      actor_type: "developer",
      actor_label: "Developer",
      action: "item.edited",
      entity_type: "item",
      entity_id: itemId,
      before_value: { label: existingItem.label, status: existingItem.status },
      after_value: {
        label: updatedFields.label,
        status: updatedFields.status,
        source: "USER",
      },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "updateItem:audit");

    await broadcastBriefEvent({
      brief_id: ws.brief.id,
      event_type: "item.updated",
      version: nextVersion,
    });

    return {
      item: {
        ...updatedItem,
        start: updatedItem.start_offset ?? null,
        end: updatedItem.end_offset ?? null,
      },
      briefVersion: nextVersion,
    };
  }

  const db = readLocalDb();
  const itemIdx = db.items.findIndex((i) => i.id === itemId);
  if (itemIdx === -1) {
    throw new AppError("NOT_FOUND", "Item not found.", 404);
  }
  const existing = db.items[itemIdx];
  const briefIdx = db.briefs.findIndex((b) => b.id === existing.brief_id);
  if (briefIdx === -1) {
    throw new AppError("NOT_FOUND", "Parent brief not found.", 404);
  }
  const brief = db.briefs[briefIdx];
  if (brief.user_id !== userId) {
    throw new AppError("FORBIDDEN", "Forbidden.", 403);
  }
  if (brief.version !== expectedVersion) {
    throw new AppError(
      "STALE_WRITE",
      "The brief was modified elsewhere. Please refresh and retry.",
      409,
      { expected_version: expectedVersion, current_version: brief.version }
    );
  }

  const before = { label: existing.label, status: existing.status };
  const updated = {
    ...existing,
    label: patch.label ?? existing.label,
    status: patch.status ?? existing.status,
    hint: patch.hint ?? existing.hint,
    section_key:
      patch.section_key !== undefined ? patch.section_key : existing.section_key,
    source: "USER" as const,
    origin: "human" as const,
    is_edited: true,
    version: existing.version + 1,
  };
  db.items[itemIdx] = updated;

  const briefItems = db.items.filter((i) => i.brief_id === brief.id);
  const briefQuestions = db.questions.filter((q) => q.brief_id === brief.id);
  const checklist = getChecklistForProjectType(brief.project_type);
  const { sections } = generateBriefFromVerifiedItems(
    briefItems,
    checklist.display_name
  );

  const nextVersion = brief.version + 1;
  const wasLocked = brief.status === "approved_locked";
  db.briefs[briefIdx] = {
    ...brief,
    brief_sections: sections,
    version: nextVersion,
    status: wasLocked ? "in_review" : brief.status,
    approved_version: wasLocked ? null : brief.approved_version,
    client_approved_at: wasLocked ? null : brief.client_approved_at,
    developer_approved_at: wasLocked ? null : brief.developer_approved_at,
    updated_at: timestamp,
  };

  db.versions.push({
    id: uuid(),
    brief_id: brief.id,
    version_number: nextVersion,
    summary: `Developer edited item "${updated.label}" (tagged USER)${wasLocked ? " — superseded locked approval" : ""}`,
    snapshot: {
      brief_sections: sections,
      items: briefItems,
      questions: briefQuestions,
    },
    approval_state: "draft",
    created_by_type: "developer",
    created_by_label: "Developer (USER edit)",
    created_at: timestamp,
  });

  db.audit_log.push({
    id: uuid(),
    brief_id: brief.id,
    actor_type: "developer",
    actor_label: "Developer",
    action: "item.edited",
    entity_type: "item",
    entity_id: itemId,
    before_value: before,
    after_value: { label: updated.label, status: updated.status, source: "USER" },
    created_at: timestamp,
  });

  writeLocalDb(db);
  return { item: updated, briefVersion: nextVersion };
}

export async function deleteItemAsDeveloper(params: {
  itemId: string;
  userId: string;
  expectedVersion: number;
}): Promise<{ briefVersion: number }> {
  const { itemId, userId, expectedVersion } = params;
  const timestamp = nowIso();
  const admin = createAdminSupabaseClient();

  if (admin) {
    const { data: existing, error: findErr } = await admin
      .from("items")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();
    assertDbOk(findErr, "deleteItem:find");
    if (!existing) throw new AppError("NOT_FOUND", "Item not found.", 404);

    const ws = await getFullBriefWorkspace(existing.brief_id, userId);
    if (ws.brief.version !== expectedVersion) {
      throw new AppError("STALE_WRITE", "Stale brief version.", 409, {
        expected_version: expectedVersion,
        current_version: ws.brief.version,
      });
    }

    const remaining = ws.items.filter((i) => i.id !== itemId);
    const checklist = getChecklistForProjectType(ws.brief.project_type);
    const { sections } = generateBriefFromVerifiedItems(
      remaining,
      checklist.display_name
    );

    const wasLocked = ws.brief.status === "approved_locked";
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId: ws.brief.id,
      expectedVersion,
      fields: {
        brief_sections: sections,
        status: wasLocked ? "in_review" : ws.brief.status,
        approved_version: wasLocked ? null : ws.brief.approved_version,
        client_approved_at: wasLocked ? null : ws.brief.client_approved_at,
        developer_approved_at: wasLocked ? null : ws.brief.developer_approved_at,
        updated_at: timestamp,
      },
    });

    const { error: delErr } = await admin.from("items").delete().eq("id", itemId);
    assertDbOk(delErr, "deleteItem:delete");

    const nextVersion = updatedBrief.version;
    const { error: verErr } = await admin.from("versions").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      version_number: nextVersion,
      summary: `Developer removed item "${existing.label}"`,
      snapshot: {
        brief_sections: sections,
        items: remaining,
        questions: ws.questions,
      },
      approval_state: "draft",
      created_by_type: "developer",
      created_by_label: "Developer",
      created_at: timestamp,
    });
    assertDbOk(verErr, "deleteItem:version");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      actor_type: "developer",
      actor_label: "Developer",
      action: "item.deleted",
      entity_type: "item",
      entity_id: itemId,
      before_value: { label: existing.label, status: existing.status },
      after_value: null,
      created_at: timestamp,
    });
    assertDbOk(auditErr, "deleteItem:audit");

    await broadcastBriefEvent({
      brief_id: ws.brief.id,
      event_type: "item.updated",
      version: nextVersion,
    });
    return { briefVersion: nextVersion };
  }

  const db = readLocalDb();
  const idx = db.items.findIndex((i) => i.id === itemId);
  if (idx === -1) throw new AppError("NOT_FOUND", "Item not found.", 404);
  const existing = db.items[idx];
  const bIdx = db.briefs.findIndex((b) => b.id === existing.brief_id);
  if (bIdx === -1 || db.briefs[bIdx].user_id !== userId) {
    throw new AppError("FORBIDDEN", "Forbidden.", 403);
  }
  if (db.briefs[bIdx].version !== expectedVersion) {
    throw new AppError("STALE_WRITE", "Stale brief version.", 409, {
      expected_version: expectedVersion,
      current_version: db.briefs[bIdx].version,
    });
  }

  db.items.splice(idx, 1);
  const remaining = db.items.filter((i) => i.brief_id === existing.brief_id);
  const checklist = getChecklistForProjectType(db.briefs[bIdx].project_type);
  const { sections } = generateBriefFromVerifiedItems(
    remaining,
    checklist.display_name
  );
  const nextVersion = db.briefs[bIdx].version + 1;
  const wasLocked = db.briefs[bIdx].status === "approved_locked";
  db.briefs[bIdx] = {
    ...db.briefs[bIdx],
    brief_sections: sections,
    version: nextVersion,
    status: wasLocked ? "in_review" : db.briefs[bIdx].status,
    approved_version: wasLocked ? null : db.briefs[bIdx].approved_version,
    client_approved_at: wasLocked ? null : db.briefs[bIdx].client_approved_at,
    developer_approved_at: wasLocked ? null : db.briefs[bIdx].developer_approved_at,
    updated_at: timestamp,
  };
  db.versions.push({
    id: uuid(),
    brief_id: existing.brief_id,
    version_number: nextVersion,
    summary: `Developer removed item "${existing.label}"`,
    snapshot: {
      brief_sections: sections,
      items: remaining,
      questions: db.questions.filter((q) => q.brief_id === existing.brief_id),
    },
    approval_state: "draft",
    created_by_type: "developer",
    created_by_label: "Developer",
    created_at: timestamp,
  });
  db.audit_log.push({
    id: uuid(),
    brief_id: existing.brief_id,
    actor_type: "developer",
    actor_label: "Developer",
    action: "item.deleted",
    entity_type: "item",
    entity_id: itemId,
    before_value: { label: existing.label },
    after_value: null,
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { briefVersion: nextVersion };
}

export async function updateBriefSectionsAsDeveloper(params: {
  briefId: string;
  userId: string;
  expectedVersion: number;
  title?: string;
  briefSections: BriefSections;
  expiresInDays?: number | null;
}): Promise<{ brief: BriefRecord }> {
  const { briefId, userId, expectedVersion, title, briefSections, expiresInDays } = params;
  const timestamp = nowIso();
  const admin = createAdminSupabaseClient();

  const expiresAtUpdate =
    expiresInDays === undefined
      ? undefined
      : expiresInDays === null || expiresInDays <= 0
        ? null
        : new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

  if (admin) {
    const ws = await getFullBriefWorkspace(briefId, userId);
    if (ws.brief.version !== expectedVersion) {
      throw new AppError("STALE_WRITE", "Brief was modified concurrently.", 409, {
        expected_version: expectedVersion,
        current_version: ws.brief.version,
      });
    }

    const wasLocked = ws.brief.status === "approved_locked";
    const updated = await atomicUpdateBriefInSupabase({
      briefId,
      expectedVersion,
      fields: {
        title: title ?? ws.brief.title,
        brief_sections: briefSections,
        status: wasLocked ? "in_review" : ws.brief.status,
        approved_version: wasLocked ? null : ws.brief.approved_version,
        client_approved_at: wasLocked ? null : ws.brief.client_approved_at,
        developer_approved_at: wasLocked ? null : ws.brief.developer_approved_at,
        ...(expiresAtUpdate !== undefined ? { expires_at: expiresAtUpdate } : {}),
        updated_at: timestamp,
      },
    });

    const nextVersion = updated.version;
    const { error: verErr } = await admin.from("versions").insert({
      id: uuid(),
      brief_id: briefId,
      version_number: nextVersion,
      summary: `Developer updated brief document (USER edits)${wasLocked ? " — superseded locked approval" : ""}`,
      snapshot: {
        brief_sections: briefSections,
        items: ws.items,
        questions: ws.questions,
      },
      approval_state: "draft",
      created_by_type: "developer",
      created_by_label: "Developer",
      created_at: timestamp,
    });
    assertDbOk(verErr, "updateBriefSections:version");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: "developer",
      actor_label: "Developer",
      action: "brief.edited",
      entity_type: "brief",
      entity_id: briefId,
      before_value: { version: ws.brief.version },
      after_value: { version: nextVersion, edited_by: "USER" },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "updateBriefSections:audit");

    await broadcastBriefEvent({
      brief_id: briefId,
      event_type: "brief.updated",
      version: nextVersion,
    });

    return { brief: updated };
  }

  const db = readLocalDb();
  const idx = db.briefs.findIndex((b) => b.id === briefId);
  if (idx === -1) throw new AppError("NOT_FOUND", "Brief not found.", 404);
  const brief = db.briefs[idx];
  if (brief.user_id !== userId) throw new AppError("FORBIDDEN", "Forbidden.", 403);
  if (brief.version !== expectedVersion) {
    throw new AppError("STALE_WRITE", "Brief was modified concurrently.", 409, {
      expected_version: expectedVersion,
      current_version: brief.version,
    });
  }

  const nextVersion = brief.version + 1;
  const wasLocked = brief.status === "approved_locked";
  const updated: BriefRecord = {
    ...brief,
    title: title ?? brief.title,
    brief_sections: briefSections,
    version: nextVersion,
    status: wasLocked ? "in_review" : brief.status,
    approved_version: wasLocked ? null : brief.approved_version,
    client_approved_at: wasLocked ? null : brief.client_approved_at,
    developer_approved_at: wasLocked ? null : brief.developer_approved_at,
    expires_at:
      expiresAtUpdate !== undefined ? expiresAtUpdate : brief.expires_at,
    updated_at: timestamp,
  };
  db.briefs[idx] = updated;

  db.versions.push({
    id: uuid(),
    brief_id: briefId,
    version_number: nextVersion,
    summary: `Developer updated brief document (USER edits)${wasLocked ? " — superseded locked approval" : ""}`,
    snapshot: {
      brief_sections: briefSections,
      items: db.items.filter((i) => i.brief_id === briefId),
      questions: db.questions.filter((q) => q.brief_id === briefId),
    },
    approval_state: "draft",
    created_by_type: "developer",
    created_by_label: "Developer",
    created_at: timestamp,
  });

  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: "developer",
    actor_label: "Developer",
    action: "brief.edited",
    entity_type: "brief",
    entity_id: briefId,
    before_value: { version: brief.version },
    after_value: { version: nextVersion, edited_by: "USER" },
    created_at: timestamp,
  });

  writeLocalDb(db);
  return { brief: updated };
}

export async function deleteBriefAsDeveloper(briefId: string, userId: string): Promise<void> {
  const admin = createAdminSupabaseClient();
  if (admin) {
    const ws = await getFullBriefWorkspace(briefId, userId);
    const { error } = await admin.from("briefs").delete().eq("id", ws.brief.id);
    assertDbOk(error, "deleteBrief");
    return;
  }

  const db = readLocalDb();
  const brief = db.briefs.find((b) => b.id === briefId);
  if (!brief) throw new AppError("NOT_FOUND", "Brief not found.", 404);
  if (brief.user_id !== userId) throw new AppError("FORBIDDEN", "Forbidden.", 403);

  db.briefs = db.briefs.filter((b) => b.id !== briefId);
  db.items = db.items.filter((i) => i.brief_id !== briefId);
  db.questions = db.questions.filter((q) => q.brief_id !== briefId);
  db.replies = db.replies.filter((r) => r.brief_id !== briefId);
  db.milestones = db.milestones.filter((m) => m.brief_id !== briefId);
  db.versions = db.versions.filter((v) => v.brief_id !== briefId);
  db.audit_log = db.audit_log.filter((a) => a.brief_id !== briefId);
  db.share_links = db.share_links.filter((s) => s.brief_id !== briefId);
  db.change_requests = (db.change_requests || []).filter(
    (c) => c.brief_id !== briefId
  );
  writeLocalDb(db);
}

export async function createShareLink(params: {
  briefId: string;
  userId: string;
  label: string;
  expiresInDays: number;
}): Promise<{
  share_link_id: string;
  raw_code_once: string;
  code_prefix: string;
  expires_at: string;
}> {
  const { briefId, userId, label, expiresInDays } = params;
  const ws = await getFullBriefWorkspace(briefId, userId);

  const { rawCode, codeHash, codePrefix } = generateShareToken();
  const createdAt = nowIso();
  const expiresAt = new Date(
    Date.now() + expiresInDays * 24 * 60 * 60 * 1000
  ).toISOString();
  const shareLinkId = uuid();

  const linkRow: ShareLinkRecord = {
    id: shareLinkId,
    brief_id: briefId,
    created_by: userId,
    code_hash: codeHash,
    code_prefix: codePrefix,
    label,
    expires_at: expiresAt,
    revoked_at: null,
    last_accessed_at: null,
    created_at: createdAt,
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error: insertErr } = await admin.from("share_links").insert(linkRow);
    assertDbOk(insertErr, "createShareLink:insert");

    if (ws.brief.status === "draft" || ws.brief.status === "in_review") {
      const { error: statusErr } = await admin
        .from("briefs")
        .update({ status: "awaiting_client", updated_at: createdAt })
        .eq("id", briefId);
      assertDbOk(statusErr, "createShareLink:updateBriefStatus");
    }

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: "developer",
      actor_label: "Developer",
      action: "share_link.created",
      entity_type: "share_link",
      entity_id: shareLinkId,
      before_value: null,
      after_value: { code_prefix: codePrefix, expires_at: expiresAt },
      created_at: createdAt,
    });
    assertDbOk(auditErr, "createShareLink:audit");

    return {
      share_link_id: shareLinkId,
      raw_code_once: rawCode,
      code_prefix: codePrefix,
      expires_at: expiresAt,
    };
  }

  const db = readLocalDb();
  db.share_links.unshift(linkRow);
  const bIdx = db.briefs.findIndex((b) => b.id === briefId);
  if (
    bIdx !== -1 &&
    (db.briefs[bIdx].status === "draft" || db.briefs[bIdx].status === "in_review")
  ) {
    db.briefs[bIdx].status = "awaiting_client";
    db.briefs[bIdx].updated_at = createdAt;
  }
  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: "developer",
    actor_label: "Developer",
    action: "share_link.created",
    entity_type: "share_link",
    entity_id: shareLinkId,
    before_value: null,
    after_value: { code_prefix: codePrefix, expires_at: expiresAt },
    created_at: createdAt,
  });
  writeLocalDb(db);

  return {
    share_link_id: shareLinkId,
    raw_code_once: rawCode,
    code_prefix: codePrefix,
    expires_at: expiresAt,
  };
}

export async function revokeShareLink(params: {
  shareLinkId: string;
  userId: string;
}): Promise<{ briefId: string }> {
  const { shareLinkId, userId } = params;
  const timestamp = nowIso();
  const admin = createAdminSupabaseClient();

  if (admin) {
    const { data: link, error: findErr } = await admin
      .from("share_links")
      .select("*")
      .eq("id", shareLinkId)
      .maybeSingle();
    assertDbOk(findErr, "revokeShareLink:find");
    if (!link) throw new AppError("NOT_FOUND", "Share link not found.", 404);
    const ws = await getFullBriefWorkspace(link.brief_id, userId);

    const { error: updErr } = await admin
      .from("share_links")
      .update({ revoked_at: timestamp })
      .eq("id", shareLinkId);
    assertDbOk(updErr, "revokeShareLink:update");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      actor_type: "developer",
      actor_label: "Developer",
      action: "share_link.revoked",
      entity_type: "share_link",
      entity_id: shareLinkId,
      before_value: { revoked_at: null },
      after_value: { revoked_at: timestamp },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "revokeShareLink:audit");

    await broadcastBriefEvent({
      brief_id: ws.brief.id,
      event_type: "share.revoked",
      version: ws.brief.version,
    });
    return { briefId: ws.brief.id };
  }

  const db = readLocalDb();
  const idx = db.share_links.findIndex((s) => s.id === shareLinkId);
  if (idx === -1) throw new AppError("NOT_FOUND", "Share link not found.", 404);
  const link = db.share_links[idx];
  const brief = db.briefs.find((b) => b.id === link.brief_id);
  if (!brief || brief.user_id !== userId) {
    throw new AppError("FORBIDDEN", "Forbidden.", 403);
  }
  db.share_links[idx].revoked_at = timestamp;
  db.audit_log.push({
    id: uuid(),
    brief_id: brief.id,
    actor_type: "developer",
    actor_label: "Developer",
    action: "share_link.revoked",
    entity_type: "share_link",
    entity_id: shareLinkId,
    before_value: { revoked_at: null },
    after_value: { revoked_at: timestamp },
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { briefId: brief.id };
}

export async function validateShareCode(
  rawCode: string
): Promise<{ shareLink: ShareLinkRecord; briefId: string }> {
  const codeHash = hashToken(rawCode);
  const admin = createAdminSupabaseClient();

  let link: ShareLinkRecord | null = null;
  if (admin) {
    const { data, error } = await admin
      .from("share_links")
      .select("*")
      .eq("code_hash", codeHash)
      .maybeSingle();
    assertDbOk(error, "validateShareCode");
    link = (data as ShareLinkRecord) || null;
  } else {
    const db = readLocalDb();
    link = db.share_links.find((s) => s.code_hash === codeHash) || null;
  }

  if (!link) {
    throw new AppError("INVALID_SHARE_CODE", "This share link is invalid.", 403);
  }
  if (link.revoked_at) {
    throw new AppError(
      "SHARE_LINK_REVOKED",
      "This share link has been revoked by the developer.",
      410
    );
  }
  if (new Date(link.expires_at).getTime() <= Date.now()) {
    throw new AppError(
      "SHARE_LINK_EXPIRED",
      "This share link has expired. Ask the developer for a fresh link.",
      410
    );
  }

  if (admin) {
    const { error: touchErr } = await admin
      .from("share_links")
      .update({ last_accessed_at: nowIso() })
      .eq("id", link.id);
    assertDbOk(touchErr, "validateShareCode:touch");
  } else {
    const db = readLocalDb();
    const idx = db.share_links.findIndex((s) => s.id === link!.id);
    if (idx !== -1) {
      db.share_links[idx].last_accessed_at = nowIso();
      writeLocalDb(db);
    }
  }

  return { shareLink: link, briefId: link.brief_id };
}

export async function recordClientReply(params: {
  briefId: string;
  shareLinkId: string;
  questionId: string;
  clientLabel: string;
  answerText: string;
  selectedReadingId?: string;
  expectedVersion: number;
  verifiedItem: BriefItem;
  contradiction: { hasContradiction: boolean; note?: string };
}): Promise<{ briefVersion: number; reply: ReplyRecord }> {
  const {
    briefId,
    shareLinkId,
    questionId,
    clientLabel,
    answerText,
    selectedReadingId,
    expectedVersion,
    verifiedItem,
    contradiction,
  } = params;

  const timestamp = nowIso();
  const ws = await getFullBriefWorkspace(briefId);

  if (ws.brief.version !== expectedVersion) {
    throw new AppError(
      "STALE_WRITE",
      "Brief updated while submitting reply. Refreshing latest version.",
      409,
      { expected_version: expectedVersion, current_version: ws.brief.version }
    );
  }

  const newItemId = uuid();
  const newItem: BriefItem & { id: string; brief_id: string } = {
    ...verifiedItem,
    id: newItemId,
    brief_id: briefId,
    created_at: timestamp,
  };

  const replyRecord: ReplyRecord = {
    id: uuid(),
    brief_id: briefId,
    question_id: questionId,
    share_link_id: shareLinkId,
    client_label: clientLabel || "Client",
    answer_text: answerText,
    selected_reading_id: selectedReadingId ?? null,
    is_contradiction: contradiction.hasContradiction,
    contradiction_note: contradiction.note ?? null,
    created_item_id: newItemId,
    created_at: timestamp,
  };

  const updatedItems = [...ws.items, newItem];
  const checklist = getChecklistForProjectType(ws.brief.project_type);
  const { sections } = generateBriefFromVerifiedItems(
    updatedItems,
    checklist.display_name
  );
  const nextQStatus = contradiction.hasContradiction ? "contradiction" : "answered";

  const admin = createAdminSupabaseClient();
  if (admin) {
    const wasLocked = ws.brief.status === "approved_locked";
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId,
      expectedVersion,
      fields: {
        brief_sections: sections,
        status: wasLocked ? "in_review" : ws.brief.status,
        approved_version: wasLocked ? null : ws.brief.approved_version,
        client_approved_at: wasLocked ? null : ws.brief.client_approved_at,
        developer_approved_at: wasLocked ? null : ws.brief.developer_approved_at,
        updated_at: timestamp,
      },
    });

    const nextVersion = updatedBrief.version;

    const { error: itemErr } = await admin.from("items").insert({
      id: newItem.id,
      brief_id: briefId,
      status: newItem.status,
      category: newItem.category,
      label: newItem.label,
      quote: newItem.quote,
      start_offset: null,
      end_offset: null,
      source: "CLIENT",
      origin: "human",
      hint: newItem.hint,
      section_key: newItem.section_key ?? null,
      is_edited: false,
      version: 1,
      created_at: timestamp,
    });
    assertDbOk(itemErr, "recordReply:insertItem");

    const { error: qErr } = await admin
      .from("questions")
      .update({ status: nextQStatus })
      .eq("id", questionId);
    assertDbOk(qErr, "recordReply:updateQuestion");

    const { error: rErr } = await admin.from("replies").insert(replyRecord);
    assertDbOk(rErr, "recordReply:insertReply");

    const { error: vErr } = await admin.from("versions").insert({
      id: uuid(),
      brief_id: briefId,
      version_number: nextVersion,
      summary: `Client answered question (${contradiction.hasContradiction ? "Contradiction flagged" : "Confirmed CLIENT reply"})`,
      snapshot: {
        brief_sections: sections,
        items: updatedItems,
        questions: ws.questions.map((q) =>
          q.id === questionId ? { ...q, status: nextQStatus } : q
        ),
      },
      approval_state: "draft",
      created_by_type: "client",
      created_by_label: clientLabel || "Client",
      created_at: timestamp,
    });
    assertDbOk(vErr, "recordReply:insertVersion");

    const { error: aErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: "client",
      actor_label: clientLabel || "Client",
      action: contradiction.hasContradiction
        ? "reply.contradiction_flagged"
        : "reply.submitted",
      entity_type: "reply",
      entity_id: replyRecord.id,
      before_value: { question_id: questionId, status: "open" },
      after_value: {
        answer_text: answerText,
        selected_reading_id: selectedReadingId ?? null,
        contradiction: contradiction.hasContradiction,
      },
      created_at: timestamp,
    });
    assertDbOk(aErr, "recordReply:insertAudit");

    await broadcastBriefEvent({
      brief_id: briefId,
      event_type: "reply.created",
      version: nextVersion,
    });

    return { briefVersion: nextVersion, reply: replyRecord };
  }

  const db = readLocalDb();
  db.items.push(newItem);
  const qIdx = db.questions.findIndex((q) => q.id === questionId);
  if (qIdx !== -1) {
    db.questions[qIdx].status = nextQStatus;
  }
  db.replies.unshift(replyRecord);

  const bIdx = db.briefs.findIndex((b) => b.id === briefId);
  const nextVersion = db.briefs[bIdx].version + 1;
  const wasLocked = db.briefs[bIdx].status === "approved_locked";
  db.briefs[bIdx] = {
    ...db.briefs[bIdx],
    brief_sections: sections,
    version: nextVersion,
    status: wasLocked ? "in_review" : db.briefs[bIdx].status,
    approved_version: wasLocked ? null : db.briefs[bIdx].approved_version,
    client_approved_at: wasLocked ? null : db.briefs[bIdx].client_approved_at,
    developer_approved_at: wasLocked ? null : db.briefs[bIdx].developer_approved_at,
    updated_at: timestamp,
  };

  db.versions.push({
    id: uuid(),
    brief_id: briefId,
    version_number: nextVersion,
    summary: `Client answered question (${contradiction.hasContradiction ? "Contradiction flagged" : "Confirmed CLIENT reply"})`,
    snapshot: {
      brief_sections: sections,
      items: db.items.filter((i) => i.brief_id === briefId),
      questions: db.questions.filter((q) => q.brief_id === briefId),
    },
    approval_state: "draft",
    created_by_type: "client",
    created_by_label: clientLabel || "Client",
    created_at: timestamp,
  });

  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: "client",
    actor_label: clientLabel || "Client",
    action: contradiction.hasContradiction
      ? "reply.contradiction_flagged"
      : "reply.submitted",
    entity_type: "reply",
    entity_id: replyRecord.id,
    before_value: { question_id: questionId, status: "open" },
    after_value: {
      answer_text: answerText,
      selected_reading_id: selectedReadingId ?? null,
    },
    created_at: timestamp,
  });

  writeLocalDb(db);
  return { briefVersion: nextVersion, reply: replyRecord };
}

export async function approveBrief(params: {
  briefId: string;
  actor: "client" | "developer";
  userId?: string;
  expectedVersion: number;
  signature?: ApprovalSignature;
}): Promise<{ brief: BriefRecord; locked: boolean; contentHash: string }> {
  const { briefId, actor, userId, expectedVersion, signature } = params;
  const timestamp = nowIso();
  const ws = await getFullBriefWorkspace(
    briefId,
    actor === "developer" ? userId : undefined
  );

  if (ws.brief.version !== expectedVersion) {
    throw new AppError("STALE_WRITE", "Brief version changed; refresh first.", 409, {
      expected_version: expectedVersion,
      current_version: ws.brief.version,
    });
  }

  const nextVersion = ws.brief.version + 1;
  const clientApprovedAt =
    actor === "client" ? timestamp : ws.brief.client_approved_at;
  const developerApprovedAt =
    actor === "developer" ? timestamp : ws.brief.developer_approved_at;

  const bothApproved = Boolean(clientApprovedAt && developerApprovedAt);
  const nextStatus: BriefStatus = bothApproved
    ? "approved_locked"
    : clientApprovedAt
      ? "client_approved"
      : ws.brief.status;

  const approvalState = bothApproved
    ? "locked_approved"
    : clientApprovedAt
      ? "client_approved"
      : "draft";

  const contentHash = computeBriefContentHash({
    briefId,
    title: ws.brief.title,
    version: nextVersion,
    briefSections: ws.brief.brief_sections,
    confirmedItems: ws.items.filter((i) => i.status === "Confirmed"),
  });

  // Carry forward prior signature if developer is countersigning a client-signed brief
  const prevClientSig = ws.versions.find((v) => v.snapshot.client_signature)
    ?.snapshot.client_signature;
  const normalizedSignature: ApprovalSignature | undefined = signature
    ? {
        ...signature,
        signed_at_utc: timestamp,
        content_hash: contentHash,
      }
    : undefined;
  const clientSignature =
    actor === "client" ? normalizedSignature : prevClientSig;
  const developerSignature =
    actor === "developer" ? normalizedSignature : undefined;

  const snapshotPayload = {
    brief_sections: ws.brief.brief_sections,
    items: ws.items,
    questions: ws.questions,
    content_hash: contentHash,
    ...(clientSignature ? { client_signature: clientSignature } : {}),
    ...(developerSignature ? { developer_signature: developerSignature } : {}),
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const updated = await atomicUpdateBriefInSupabase({
      briefId,
      expectedVersion,
      fields: {
        status: nextStatus,
        approved_version: bothApproved ? nextVersion : ws.brief.approved_version,
        client_approved_at: clientApprovedAt,
        developer_approved_at: developerApprovedAt,
        updated_at: timestamp,
      },
    });

    const { error: verErr } = await admin.from("versions").insert({
      id: uuid(),
      brief_id: briefId,
      version_number: nextVersion,
      summary: bothApproved
        ? `Two-sided approval locked (Client + Developer countersign)`
        : `${actor === "client" ? "Client approved brief" : "Developer signed brief"}${signature ? ` (${signature.method} signature by ${signature.signer_name})` : ""}`,
      snapshot: snapshotPayload,
      approval_state: approvalState,
      created_by_type: actor,
      created_by_label:
        signature?.signer_name || (actor === "client" ? "Client" : "Developer"),
      created_at: timestamp,
    });
    assertDbOk(verErr, "approveBrief:version");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: actor,
      actor_label:
        signature?.signer_name || (actor === "client" ? "Client" : "Developer"),
      action: bothApproved ? "brief.locked_approved" : `brief.${actor}_approved`,
      entity_type: "brief",
      entity_id: briefId,
      before_value: { status: ws.brief.status, version: ws.brief.version },
      after_value: {
        status: nextStatus,
        version: nextVersion,
        content_hash: contentHash,
        signature_method: signature?.method ?? null,
      },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "approveBrief:audit");

    await broadcastBriefEvent({
      brief_id: briefId,
      event_type: "brief.approved",
      version: nextVersion,
    });

    return { brief: updated, locked: bothApproved, contentHash };
  }

  const db = readLocalDb();
  const idx = db.briefs.findIndex((b) => b.id === briefId);
  const updated: BriefRecord = {
    ...db.briefs[idx],
    status: nextStatus,
    version: nextVersion,
    approved_version: bothApproved ? nextVersion : db.briefs[idx].approved_version,
    client_approved_at: clientApprovedAt,
    developer_approved_at: developerApprovedAt,
    updated_at: timestamp,
  };
  db.briefs[idx] = updated;

  db.versions.push({
    id: uuid(),
    brief_id: briefId,
    version_number: nextVersion,
    summary: bothApproved
      ? `Two-sided approval locked (Client + Developer countersign)`
      : `${actor === "client" ? "Client approved brief" : "Developer signed brief"}${signature ? ` (${signature.method} signature by ${signature.signer_name})` : ""}`,
    snapshot: snapshotPayload,
    approval_state: approvalState,
    created_by_type: actor,
    created_by_label:
      signature?.signer_name || (actor === "client" ? "Client" : "Developer"),
    created_at: timestamp,
  });

  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: actor,
    actor_label:
      signature?.signer_name || (actor === "client" ? "Client" : "Developer"),
    action: bothApproved ? "brief.locked_approved" : `brief.${actor}_approved`,
    entity_type: "brief",
    entity_id: briefId,
    before_value: { status: ws.brief.status, version: ws.brief.version },
    after_value: {
      status: nextStatus,
      version: nextVersion,
      content_hash: contentHash,
      signature_method: signature?.method ?? null,
    },
    created_at: timestamp,
  });

  writeLocalDb(db);
  return { brief: updated, locked: bothApproved, contentHash };
}

export async function createMilestone(params: {
  briefId: string;
  userId: string;
  title: string;
  description: string;
  dueDate: string | null;
  linkedItemIds: string[];
  expectedVersion: number;
}): Promise<{ milestone: MilestoneRecord; briefVersion: number }> {
  const {
    briefId,
    userId,
    title,
    description,
    dueDate,
    linkedItemIds,
    expectedVersion,
  } = params;
  const ws = await getFullBriefWorkspace(briefId, userId);

  if (ws.brief.version !== expectedVersion) {
    throw new AppError("STALE_WRITE", "Brief version changed.", 409, {
      expected_version: expectedVersion,
      current_version: ws.brief.version,
    });
  }

  const confirmedIds = new Set(
    ws.items.filter((i) => i.status === "Confirmed").map((i) => i.id)
  );
  for (const id of linkedItemIds) {
    if (!confirmedIds.has(id)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Milestones can only link to Confirmed requirements.",
        400
      );
    }
  }

  const timestamp = nowIso();
  const milestoneId = uuid();

  const milestone: MilestoneRecord = {
    id: milestoneId,
    brief_id: briefId,
    title,
    description,
    due_date: dueDate,
    status: "todo",
    progress: 0,
    developer_update: "",
    client_approved: false,
    client_approved_at: null,
    linked_item_ids: linkedItemIds,
    version: 1,
    created_at: timestamp,
    updated_at: timestamp,
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId,
      expectedVersion,
      fields: { updated_at: timestamp },
    });

    const { error: msErr } = await admin.from("milestones").insert({
      id: milestoneId,
      brief_id: briefId,
      title,
      description,
      due_date: dueDate,
      status: "todo",
      progress: 0,
      developer_update: "",
      client_approved: false,
      version: 1,
      created_at: timestamp,
      updated_at: timestamp,
    });
    assertDbOk(msErr, "createMilestone:insert");

    if (linkedItemIds.length > 0) {
      const { error: miErr } = await admin.from("milestone_items").insert(
        linkedItemIds.map((itemId) => ({
          milestone_id: milestoneId,
          item_id: itemId,
        }))
      );
      assertDbOk(miErr, "createMilestone:items");
    }

    const nextVersion = updatedBrief.version;
    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: "developer",
      actor_label: "Developer",
      action: "milestone.created",
      entity_type: "milestone",
      entity_id: milestoneId,
      before_value: null,
      after_value: { title, linked_items: linkedItemIds.length },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "createMilestone:audit");

    await broadcastBriefEvent({
      brief_id: briefId,
      event_type: "milestone.updated",
      version: nextVersion,
    });

    return { milestone, briefVersion: nextVersion };
  }

  const nextVersion = ws.brief.version + 1;
  const db = readLocalDb();
  db.milestones.push(milestone);
  const bIdx = db.briefs.findIndex((b) => b.id === briefId);
  db.briefs[bIdx].version = nextVersion;
  db.briefs[bIdx].updated_at = timestamp;
  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: "developer",
    actor_label: "Developer",
    action: "milestone.created",
    entity_type: "milestone",
    entity_id: milestoneId,
    before_value: null,
    after_value: { title, linked_items: linkedItemIds.length },
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { milestone, briefVersion: nextVersion };
}

export async function updateMilestoneAsDeveloper(params: {
  milestoneId: string;
  userId: string;
  expectedVersion: number;
  patch: {
    title?: string;
    description?: string;
    due_date?: string | null;
    status?: "todo" | "in_progress" | "awaiting_approval" | "completed";
    progress?: number;
    developer_update?: string;
  };
}): Promise<{ milestone: MilestoneRecord; briefVersion: number }> {
  const { milestoneId, userId, expectedVersion, patch } = params;
  const timestamp = nowIso();
  const admin = createAdminSupabaseClient();

  if (admin) {
    const { data: existing, error: findErr } = await admin
      .from("milestones")
      .select("*, milestone_items(item_id)")
      .eq("id", milestoneId)
      .maybeSingle();
    assertDbOk(findErr, "updateMilestone:find");
    if (!existing) throw new AppError("NOT_FOUND", "Milestone not found.", 404);

    const ws = await getFullBriefWorkspace(existing.brief_id, userId);
    if (ws.brief.version !== expectedVersion) {
      throw new AppError("STALE_WRITE", "Brief version changed.", 409, {
        expected_version: expectedVersion,
        current_version: ws.brief.version,
      });
    }

    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId: ws.brief.id,
      expectedVersion,
      fields: { updated_at: timestamp },
    });

    const { data: updated, error: updErr } = await admin
      .from("milestones")
      .update({
        ...patch,
        version: existing.version + 1,
        updated_at: timestamp,
      })
      .eq("id", milestoneId)
      .select("*")
      .single();
    assertDbOk(updErr, "updateMilestone:update");

    const nextVersion = updatedBrief.version;
    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      actor_type: "developer",
      actor_label: "Developer",
      action: "milestone.updated",
      entity_type: "milestone",
      entity_id: milestoneId,
      before_value: { status: existing.status, progress: existing.progress },
      after_value: patch,
      created_at: timestamp,
    });
    assertDbOk(auditErr, "updateMilestone:audit");

    await broadcastBriefEvent({
      brief_id: ws.brief.id,
      event_type: "milestone.updated",
      version: nextVersion,
    });
    return {
      milestone: {
        ...updated,
        linked_item_ids: Array.isArray(existing.milestone_items)
          ? existing.milestone_items.map((mi: { item_id: string }) => mi.item_id)
          : [],
      } as MilestoneRecord,
      briefVersion: nextVersion,
    };
  }

  const db = readLocalDb();
  const mIdx = db.milestones.findIndex((m) => m.id === milestoneId);
  if (mIdx === -1) throw new AppError("NOT_FOUND", "Milestone not found.", 404);
  const existing = db.milestones[mIdx];
  const bIdx = db.briefs.findIndex((b) => b.id === existing.brief_id);
  if (bIdx === -1 || db.briefs[bIdx].user_id !== userId) {
    throw new AppError("FORBIDDEN", "Forbidden.", 403);
  }
  if (db.briefs[bIdx].version !== expectedVersion) {
    throw new AppError("STALE_WRITE", "Brief version changed.", 409, {
      expected_version: expectedVersion,
      current_version: db.briefs[bIdx].version,
    });
  }

  const updated: MilestoneRecord = {
    ...existing,
    ...patch,
    version: existing.version + 1,
    updated_at: timestamp,
  };
  db.milestones[mIdx] = updated;
  const nextVersion = db.briefs[bIdx].version + 1;
  db.briefs[bIdx].version = nextVersion;
  db.briefs[bIdx].updated_at = timestamp;
  db.audit_log.push({
    id: uuid(),
    brief_id: existing.brief_id,
    actor_type: "developer",
    actor_label: "Developer",
    action: "milestone.updated",
    entity_type: "milestone",
    entity_id: milestoneId,
    before_value: { status: existing.status, progress: existing.progress },
    after_value: patch,
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { milestone: updated, briefVersion: nextVersion };
}

export async function approveMilestoneAsClient(params: {
  milestoneId: string;
  briefId: string;
  expectedVersion: number;
}): Promise<{ milestone: MilestoneRecord; briefVersion: number }> {
  const { milestoneId, briefId, expectedVersion } = params;
  const timestamp = nowIso();
  const ws = await getFullBriefWorkspace(briefId);

  if (ws.brief.version !== expectedVersion) {
    throw new AppError("STALE_WRITE", "Brief version changed.", 409, {
      expected_version: expectedVersion,
      current_version: ws.brief.version,
    });
  }

  const target = ws.milestones.find((m) => m.id === milestoneId);
  if (!target) throw new AppError("NOT_FOUND", "Milestone not found.", 404);

  const admin = createAdminSupabaseClient();
  if (admin) {
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId,
      expectedVersion,
      fields: { updated_at: timestamp },
    });

    const { data: updated, error: msErr } = await admin
      .from("milestones")
      .update({
        client_approved: true,
        client_approved_at: timestamp,
        status: "completed",
        progress: 100,
        version: target.version + 1,
        updated_at: timestamp,
      })
      .eq("id", milestoneId)
      .select("*")
      .single();
    assertDbOk(msErr, "approveMilestone:update");

    const nextVersion = updatedBrief.version;
    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: "client",
      actor_label: "Client",
      action: "milestone.approved",
      entity_type: "milestone",
      entity_id: milestoneId,
      before_value: { status: target.status, client_approved: false },
      after_value: { status: "completed", client_approved: true },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "approveMilestone:audit");

    await broadcastBriefEvent({
      brief_id: briefId,
      event_type: "milestone.updated",
      version: nextVersion,
    });

    return {
      milestone: { ...updated, linked_item_ids: target.linked_item_ids } as MilestoneRecord,
      briefVersion: nextVersion,
    };
  }

  const nextVersion = ws.brief.version + 1;
  const db = readLocalDb();
  const mIdx = db.milestones.findIndex((m) => m.id === milestoneId);
  const updated: MilestoneRecord = {
    ...db.milestones[mIdx],
    client_approved: true,
    client_approved_at: timestamp,
    status: "completed",
    progress: 100,
    version: db.milestones[mIdx].version + 1,
    updated_at: timestamp,
  };
  db.milestones[mIdx] = updated;
  const bIdx = db.briefs.findIndex((b) => b.id === briefId);
  db.briefs[bIdx].version = nextVersion;
  db.briefs[bIdx].updated_at = timestamp;
  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: "client",
    actor_label: "Client",
    action: "milestone.approved",
    entity_type: "milestone",
    entity_id: milestoneId,
    before_value: { status: target.status, client_approved: false },
    after_value: { status: "completed", client_approved: true },
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { milestone: updated, briefVersion: nextVersion };
}

/**
 * Best-effort Supabase pgvector sync & semantic lookup for Scope Shield.
 * Gracefully degrades to empty matches if migration 005 has not been applied yet
 * or when running in local dev mode.
 */
export async function queryPgVectorMatchesForScopeShield(params: {
  briefId: string;
  signedVersionNumber: number;
  signedCorpus: Array<{ itemId?: string; text: string }>;
  newRequestText: string;
}): Promise<Record<string, { text: string; similarity: number }>> {
  const admin = createAdminSupabaseClient();
  if (!admin) return {};

  try {
    // Check if embeddings for this signed version exist yet; if not, seed them
    const { data: existing, error: checkErr } = await admin
      .from("brief_item_embeddings")
      .select("id")
      .eq("brief_id", params.briefId)
      .eq("version_number", params.signedVersionNumber)
      .limit(1);

    if (checkErr) {
      // Table may not exist yet before migration 005 — fail safe
      return {};
    }

    if (!existing || existing.length === 0) {
      const rows = params.signedCorpus
        .filter((entry) => entry.text.trim().length > 0)
        .slice(0, 60)
        .map((entry) => ({
          brief_id: params.briefId,
          item_id: entry.itemId ?? null,
          version_number: params.signedVersionNumber,
          content_text: entry.text.slice(0, 1000),
          embedding: formatPgVectorLiteral(computeConceptEmbedding(entry.text)),
          embedding_source: "concept_v1",
        }));

      if (rows.length > 0) {
        await admin.from("brief_item_embeddings").insert(rows);
      }
    }

    const spans = splitSentenceSpans(params.newRequestText);
    const out: Record<string, { text: string; similarity: number }> = {};

    for (const span of spans) {
      const geminiVec = await fetchGeminiEmbedding256(span.text);
      const queryVec = geminiVec || computeConceptEmbedding(span.text);
      const { data: matches, error: rpcErr } = await admin.rpc(
        "match_signed_brief_items",
        {
          p_brief_id: params.briefId,
          p_version_number: params.signedVersionNumber,
          p_query_embedding: formatPgVectorLiteral(queryVec),
          p_match_threshold: 0.56,
          p_match_count: 1,
        }
      );

      if (!rpcErr && Array.isArray(matches) && matches.length > 0) {
        const top = matches[0] as { content_text: string; similarity: number };
        if (top?.content_text) {
          out[span.text] = {
            text: top.content_text,
            similarity: Number(top.similarity),
          };
        }
      }
    }

    return out;
  } catch {
    return {};
  }
}

export async function createScopeChangeRequest(params: {
  briefId: string;
  userId: string;
  signedVersionNumber: number;
  newRequestText: string;
  comparisonResult: ScopeShieldResult;
  noteOverride?: string;
  confirmSave: boolean;
}): Promise<{ changeRequest: ChangeRequestRecord; briefVersion: number }> {
  const {
    briefId,
    userId,
    signedVersionNumber,
    newRequestText,
    comparisonResult,
    noteOverride,
    confirmSave,
  } = params;
  const ws = await getFullBriefWorkspace(briefId, userId);
  const timestamp = nowIso();
  const id = uuid();
  const status: ScopeShieldStatus = confirmSave ? "proposed" : "draft";
  const note =
    noteOverride?.trim() || comparisonResult.neutral_change_request_note;

  const record: ChangeRequestRecord = {
    id,
    brief_id: briefId,
    signed_version_number: signedVersionNumber,
    new_request_text: newRequestText,
    comparison_result: comparisonResult,
    out_of_scope_count: comparisonResult.out_of_scope_count,
    modified_count: comparisonResult.modified_count,
    in_scope_count: comparisonResult.in_scope_count,
    change_request_note: note,
    status,
    developer_confirmed_at: confirmSave ? timestamp : null,
    client_responded_at: null,
    created_at: timestamp,
    updated_at: timestamp,
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId,
      expectedVersion: ws.brief.version,
      fields: { updated_at: timestamp },
    });

    const { error: crErr } = await admin.from("scope_change_requests").insert({
      id: record.id,
      brief_id: record.brief_id,
      signed_version_number: record.signed_version_number,
      new_request_text: record.new_request_text,
      comparison_result: record.comparison_result,
      out_of_scope_count: record.out_of_scope_count,
      modified_count: record.modified_count,
      in_scope_count: record.in_scope_count,
      change_request_note: record.change_request_note,
      status: record.status,
      developer_confirmed_at: record.developer_confirmed_at,
      client_responded_at: record.client_responded_at,
      created_at: record.created_at,
      updated_at: record.updated_at,
    });
    assertDbOk(crErr, "createScopeChangeRequest:insert");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: briefId,
      actor_type: "developer",
      actor_label: confirmSave
        ? "Developer (Confirmed Change Note)"
        : "Scope Shield Agent",
      action: confirmSave
        ? "scope_shield.change_note_confirmed"
        : "scope_shield.checked",
      entity_type: "scope_change",
      entity_id: id,
      before_value: { signed_version: signedVersionNumber },
      after_value: {
        status,
        out_of_scope_count: comparisonResult.out_of_scope_count,
        modified_count: comparisonResult.modified_count,
        in_scope_count: comparisonResult.in_scope_count,
      },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "createScopeChangeRequest:audit");

    await broadcastBriefEvent({
      brief_id: briefId,
      event_type: "scope_shield.checked",
      version: updatedBrief.version,
    });

    return { changeRequest: record, briefVersion: updatedBrief.version };
  }

  const db = readLocalDb();
  const nextVersion = ws.brief.version + 1;
  db.change_requests = [record, ...(db.change_requests || [])];
  const bIdx = db.briefs.findIndex((b) => b.id === briefId);
  if (bIdx !== -1) {
    db.briefs[bIdx].version = nextVersion;
    db.briefs[bIdx].updated_at = timestamp;
  }
  db.audit_log.push({
    id: uuid(),
    brief_id: briefId,
    actor_type: "developer",
    actor_label: confirmSave
      ? "Developer (Confirmed Change Note)"
      : "Scope Shield Agent",
    action: confirmSave
      ? "scope_shield.change_note_confirmed"
      : "scope_shield.checked",
    entity_type: "scope_change",
    entity_id: id,
    before_value: { signed_version: signedVersionNumber },
    after_value: {
      status,
      out_of_scope_count: comparisonResult.out_of_scope_count,
      modified_count: comparisonResult.modified_count,
      in_scope_count: comparisonResult.in_scope_count,
    },
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { changeRequest: record, briefVersion: nextVersion };
}

export async function updateScopeChangeRequestStatus(params: {
  changeRequestId: string;
  userId?: string;
  briefIdForClient?: string;
  actorType?: "developer" | "client";
  status: "proposed" | "accepted" | "rejected";
  changeRequestNote?: string;
}): Promise<{ changeRequest: ChangeRequestRecord; briefVersion: number }> {
  const {
    changeRequestId,
    userId,
    briefIdForClient,
    actorType = "developer",
    status,
    changeRequestNote,
  } = params;
  const timestamp = nowIso();
  const admin = createAdminSupabaseClient();

  if (admin) {
    const { data: existing, error: findErr } = await admin
      .from("scope_change_requests")
      .select("*")
      .eq("id", changeRequestId)
      .maybeSingle();
    assertDbOk(findErr, "updateScopeChangeRequest:find");
    if (!existing) {
      throw new AppError("NOT_FOUND", "Change request not found.", 404);
    }

    if (actorType === "client" && existing.brief_id !== briefIdForClient) {
      throw new AppError("FORBIDDEN", "Share code does not match this change request.", 403);
    }
    if (actorType === "client" && existing.status !== "proposed") {
      throw new AppError(
        "CONFLICT",
        "Only proposed change requests can be responded to by clients.",
        409
      );
    }

    const ws = await getFullBriefWorkspace(
      existing.brief_id,
      actorType === "developer" ? userId : undefined
    );
    const updatedBrief = await atomicUpdateBriefInSupabase({
      briefId: ws.brief.id,
      expectedVersion: ws.brief.version,
      fields: { updated_at: timestamp },
    });

    const patchFields: Record<string, unknown> = {
      status,
      updated_at: timestamp,
    };
    if (changeRequestNote && actorType === "developer") {
      patchFields.change_request_note = changeRequestNote;
    }
    if (status === "proposed" && !existing.developer_confirmed_at) {
      patchFields.developer_confirmed_at = timestamp;
    }
    if (status === "accepted" || status === "rejected") {
      patchFields.client_responded_at = timestamp;
    }

    const { data: updated, error: updErr } = await admin
      .from("scope_change_requests")
      .update(patchFields)
      .eq("id", changeRequestId)
      .select("*")
      .single();
    assertDbOk(updErr, "updateScopeChangeRequest:update");

    const { error: auditErr } = await admin.from("audit_log").insert({
      id: uuid(),
      brief_id: ws.brief.id,
      actor_type: actorType,
      actor_label: actorType === "client" ? "Client" : "Developer",
      action: `scope_shield.status_${status}`,
      entity_type: "scope_change",
      entity_id: changeRequestId,
      before_value: { status: existing.status },
      after_value: { status },
      created_at: timestamp,
    });
    assertDbOk(auditErr, "updateScopeChangeRequest:audit");

    await broadcastBriefEvent({
      brief_id: ws.brief.id,
      event_type: "scope_shield.checked",
      version: updatedBrief.version,
    });

    return {
      changeRequest: updated as ChangeRequestRecord,
      briefVersion: updatedBrief.version,
    };
  }

  const db = readLocalDb();
  const list = db.change_requests || [];
  const idx = list.findIndex((c) => c.id === changeRequestId);
  if (idx === -1) {
    throw new AppError("NOT_FOUND", "Change request not found.", 404);
  }
  const existing = list[idx];
  const bIdx = db.briefs.findIndex((b) => b.id === existing.brief_id);
  if (
    bIdx === -1 ||
    (actorType === "developer" && db.briefs[bIdx].user_id !== userId) ||
    (actorType === "client" && existing.brief_id !== briefIdForClient)
  ) {
    throw new AppError("FORBIDDEN", "Forbidden.", 403);
  }
  if (actorType === "client" && existing.status !== "proposed") {
    throw new AppError(
      "CONFLICT",
      "Only proposed change requests can be responded to by clients.",
      409
    );
  }

  const nextVersion = db.briefs[bIdx].version + 1;
  const updated: ChangeRequestRecord = {
    ...existing,
    status,
    change_request_note:
      changeRequestNote && actorType === "developer"
        ? changeRequestNote
        : existing.change_request_note,
    developer_confirmed_at:
      status === "proposed" && !existing.developer_confirmed_at
        ? timestamp
        : existing.developer_confirmed_at,
    client_responded_at:
      status === "accepted" || status === "rejected"
        ? timestamp
        : existing.client_responded_at,
    updated_at: timestamp,
  };
  list[idx] = updated;
  db.change_requests = list;
  db.briefs[bIdx].version = nextVersion;
  db.briefs[bIdx].updated_at = timestamp;
  db.audit_log.push({
    id: uuid(),
    brief_id: existing.brief_id,
    actor_type: actorType,
    actor_label: actorType === "client" ? "Client" : "Developer",
    action: `scope_shield.status_${status}`,
    entity_type: "scope_change",
    entity_id: changeRequestId,
    before_value: { status: existing.status },
    after_value: { status },
    created_at: timestamp,
  });
  writeLocalDb(db);
  return { changeRequest: updated, briefVersion: nextVersion };
}

export async function logAuditEntry(params: {
  briefId: string;
  actorType: "developer" | "client" | "agent" | "system";
  actorLabel: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeValue?: unknown;
  afterValue?: unknown;
}): Promise<void> {
  const row: AuditLogRecord = {
    id: uuid(),
    brief_id: params.briefId,
    actor_type: params.actorType,
    actor_label: params.actorLabel,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    before_value: params.beforeValue ?? null,
    after_value: params.afterValue ?? null,
    created_at: nowIso(),
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error } = await admin.from("audit_log").insert(row);
    assertDbOk(error, "logAuditEntry");
    return;
  }

  const db = readLocalDb();
  db.audit_log.push(row);
  writeLocalDb(db);
}

// ---------------------------------------------------------------------------
// Custom Agency Checklists/Templates & Gmail Notification Settings/Logs
// ---------------------------------------------------------------------------

function isMissingRelationError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

async function readUserMetaMap(userId: string): Promise<Record<string, unknown>> {
  const admin = createAdminSupabaseClient();
  if (!admin) return {};
  try {
    const { data } = await admin.auth.admin.getUserById(userId);
    return (data.user?.user_metadata as Record<string, unknown>) || {};
  } catch {
    return {};
  }
}

async function mergeUserMetaMap(
  userId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const admin = createAdminSupabaseClient();
  if (!admin) return;
  const existing = await readUserMetaMap(userId);
  await admin.auth.admin.updateUserById(userId, {
    user_metadata: { ...existing, ...patch },
  });
}

export async function listAgencyTemplatesForDeveloper(
  userId: string
): Promise<AgencyTemplateRecord[]> {
  const admin = createAdminSupabaseClient();
  if (admin) {
    const { data, error } = await admin
      .from("agency_templates")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (!error) {
      return (data || []) as AgencyTemplateRecord[];
    }
    if (!isMissingRelationError(error)) {
      assertDbOk(error, "listAgencyTemplates");
    }
    const meta = await readUserMetaMap(userId);
    return Array.isArray(meta.briefready_templates)
      ? (meta.briefready_templates as AgencyTemplateRecord[])
      : [];
  }

  const db = readLocalDb();
  return (db.agency_templates || []).filter((t) => t.user_id === userId);
}

export async function getAgencyTemplateById(
  templateId: string,
  userId: string
): Promise<AgencyTemplateRecord | null> {
  const all = await listAgencyTemplatesForDeveloper(userId);
  return all.find((t) => t.id === templateId) || null;
}

export async function createAgencyTemplate(params: {
  userId: string;
  name: string;
  baseProjectType: ProjectType;
  description: string;
  decisions: CustomChecklistDecision[];
}): Promise<AgencyTemplateRecord> {
  const timestamp = nowIso();
  const record: AgencyTemplateRecord = {
    id: uuid(),
    user_id: params.userId,
    name: params.name,
    base_project_type: params.baseProjectType,
    description: params.description,
    decisions: params.decisions,
    created_at: timestamp,
    updated_at: timestamp,
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error } = await admin.from("agency_templates").insert(record);
    if (!error) return record;
    if (!isMissingRelationError(error)) {
      assertDbOk(error, "createAgencyTemplate");
    }
    const existing = await listAgencyTemplatesForDeveloper(params.userId);
    await mergeUserMetaMap(params.userId, {
      briefready_templates: [record, ...existing].slice(0, 30),
    });
    return record;
  }

  const db = readLocalDb();
  db.agency_templates = [record, ...(db.agency_templates || [])];
  writeLocalDb(db);
  return record;
}

export async function deleteAgencyTemplate(
  templateId: string,
  userId: string
): Promise<void> {
  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error } = await admin
      .from("agency_templates")
      .delete()
      .eq("id", templateId)
      .eq("user_id", userId);
    if (!error) return;
    if (!isMissingRelationError(error)) {
      assertDbOk(error, "deleteAgencyTemplate");
    }
    const existing = await listAgencyTemplatesForDeveloper(userId);
    await mergeUserMetaMap(userId, {
      briefready_templates: existing.filter((t) => t.id !== templateId),
    });
    return;
  }

  const db = readLocalDb();
  db.agency_templates = (db.agency_templates || []).filter(
    (t) => !(t.id === templateId && t.user_id === userId)
  );
  writeLocalDb(db);
}

export async function getNotificationPrefsForDeveloper(
  userId: string,
  fallbackEmail = ""
): Promise<NotificationPrefs> {
  const defaults: NotificationPrefs = {
    gmail_enabled: true,
    recipient_email: fallbackEmail,
    notify_on_reply: true,
    notify_on_contradiction: true,
    notify_on_approval: true,
    webhook_url: "",
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { data, error } = await admin
      .from("notification_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (!error && data) {
      return {
        gmail_enabled: Boolean(data.gmail_enabled),
        recipient_email: data.recipient_email || fallbackEmail,
        notify_on_reply: Boolean(data.notify_on_reply),
        notify_on_contradiction: Boolean(data.notify_on_contradiction),
        notify_on_approval: Boolean(data.notify_on_approval),
        webhook_url: data.webhook_url || "",
      };
    }
    if (error && !isMissingRelationError(error)) {
      assertDbOk(error, "getNotificationPrefs");
    }
    const meta = await readUserMetaMap(userId);
    const saved = meta.briefready_notification_prefs as
      | Partial<NotificationPrefs>
      | undefined;
    return {
      ...defaults,
      ...(saved || {}),
      recipient_email: saved?.recipient_email || fallbackEmail,
    };
  }

  const db = readLocalDb();
  const found = db.notification_settings?.find((n) => n.user_id === userId);
  if (!found) return defaults;
  return {
    gmail_enabled: found.gmail_enabled,
    recipient_email: found.recipient_email || fallbackEmail,
    notify_on_reply: found.notify_on_reply,
    notify_on_contradiction: found.notify_on_contradiction,
    notify_on_approval: found.notify_on_approval,
    webhook_url: found.webhook_url || "",
  };
}

export async function updateNotificationPrefsForDeveloper(
  userId: string,
  prefs: NotificationPrefs
): Promise<NotificationPrefs> {
  const timestamp = nowIso();
  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error } = await admin.from("notification_settings").upsert(
      {
        user_id: userId,
        ...prefs,
        updated_at: timestamp,
      },
      { onConflict: "user_id" }
    );
    if (!error) return prefs;
    if (!isMissingRelationError(error)) {
      assertDbOk(error, "updateNotificationPrefs");
    }
    await mergeUserMetaMap(userId, { briefready_notification_prefs: prefs });
    return prefs;
  }

  const db = readLocalDb();
  const list = db.notification_settings || [];
  const idx = list.findIndex((n) => n.user_id === userId);
  const entry = { ...prefs, user_id: userId, updated_at: timestamp };
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  db.notification_settings = list;
  writeLocalDb(db);
  return prefs;
}

export async function listNotificationLogsForDeveloper(
  userId: string
): Promise<NotificationLogRecord[]> {
  const admin = createAdminSupabaseClient();
  if (admin) {
    const { data, error } = await admin
      .from("notification_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!error) return (data || []) as NotificationLogRecord[];
    if (!isMissingRelationError(error)) {
      assertDbOk(error, "listNotificationLogs");
    }
    const meta = await readUserMetaMap(userId);
    return Array.isArray(meta.briefready_notification_logs)
      ? (meta.briefready_notification_logs as NotificationLogRecord[])
      : [];
  }

  const db = readLocalDb();
  return (db.notification_logs || [])
    .filter((l) => l.user_id === userId)
    .slice(0, 20);
}

export async function appendNotificationLog(
  log: Omit<NotificationLogRecord, "id" | "created_at">
): Promise<NotificationLogRecord> {
  const record: NotificationLogRecord = {
    ...log,
    id: uuid(),
    created_at: nowIso(),
  };

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { error } = await admin.from("notification_logs").insert(record);
    if (!error) return record;
    if (!isMissingRelationError(error)) {
      assertDbOk(error, "appendNotificationLog");
    }
    const existing = await listNotificationLogsForDeveloper(log.user_id);
    await mergeUserMetaMap(log.user_id, {
      briefready_notification_logs: [record, ...existing].slice(0, 20),
    });
    return record;
  }

  const db = readLocalDb();
  db.notification_logs = [record, ...(db.notification_logs || [])].slice(0, 50);
  writeLocalDb(db);
  return record;
}
