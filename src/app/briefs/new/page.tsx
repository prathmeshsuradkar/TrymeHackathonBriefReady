import { redirect } from "next/navigation";
import { DeveloperShell } from "@/components/layout/Navbar";
import { NewBriefClient } from "@/components/briefs/NewBriefClient";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

export default async function NewBriefPage() {
  const user = await getAuthenticatedDeveloper();
  if (!user) {
    redirect("/login");
  }

  return (
    <DeveloperShell userEmail={user.email}>
      <NewBriefClient />
    </DeveloperShell>
  );
}
