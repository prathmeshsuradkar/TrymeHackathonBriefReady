import { notFound, redirect } from "next/navigation";
import { DeveloperShell } from "@/components/layout/Navbar";
import { BriefWorkspaceClient } from "@/components/workspace/BriefWorkspaceClient";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";
import { getFullBriefWorkspace } from "@/lib/db/brief-store";

export default async function BriefWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getAuthenticatedDeveloper();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;

  let workspace;
  try {
    workspace = await getFullBriefWorkspace(id, user.id);
  } catch {
    notFound();
  }

  return (
    <DeveloperShell userEmail={user.email}>
      <BriefWorkspaceClient initialWorkspace={workspace} />
    </DeveloperShell>
  );
}
