#!/usr/bin/env node
/**
 * Reproducible Backup / Export Script for BriefReady (TD-12).
 * Exports all Supabase tables (or local dev JSON store) into a timestamped JSON snapshot
 * inside ./backups/ (gitignored) so data is preserved before demos or judging rounds.
 *
 * Usage:
 *   node scripts/backup-supabase.mjs
 */

import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "profiles",
  "briefs",
  "items",
  "questions",
  "share_links",
  "replies",
  "milestones",
  "milestone_items",
  "versions",
  "audit_log",
  "scope_change_requests",
];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const backupsDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupsDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(backupsDir, `briefready-backup-${stamp}.json`);

  if (
    url &&
    serviceKey &&
    !url.includes("your-project-ref") &&
    !serviceKey.includes("your-supabase-service-role-key")
  ) {
    const supabase = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const exportData = {
      exported_at: new Date().toISOString(),
      source: "supabase",
      tables: {},
    };

    for (const table of TABLES) {
      const { data, error } = await supabase.from(table).select("*");
      if (error) {
        console.warn(`Warning: skipped table "${table}" (${error.message})`);
        exportData.tables[table] = [];
      } else {
        exportData.tables[table] = data || [];
      }
    }

    fs.writeFileSync(outPath, JSON.stringify(exportData, null, 2), "utf8");
    console.log(`Supabase backup written to ${outPath}`);
    return;
  }

  const localPath = path.resolve(process.cwd(), ".next/briefready-local-db.json");
  if (!fs.existsSync(localPath)) {
    console.log("No local DB file found and Supabase env vars are not set. Nothing to back up.");
    return;
  }
  const localData = JSON.parse(fs.readFileSync(localPath, "utf8"));
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        source: "local_dev_json",
        data: localData,
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Local dev backup written to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
