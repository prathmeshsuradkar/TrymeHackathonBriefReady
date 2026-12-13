import { redirect } from "next/navigation";
import { DeveloperShell } from "@/components/layout/Navbar";
import { SettingsClient } from "@/components/settings/SettingsClient";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

export default async function SettingsPage() {
  const user = await getAuthenticatedDeveloper();
  if (!user) {
    redirect("/login");
  }

  return (
    <DeveloperShell userEmail={user.email}>
      <SettingsClient />
    </DeveloperShell>
  );
}
