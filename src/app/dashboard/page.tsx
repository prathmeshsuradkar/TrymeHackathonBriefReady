import { redirect } from "next/navigation";
import { DeveloperShell } from "@/components/layout/Navbar";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { getAuthenticatedDeveloper } from "@/lib/auth/session";

export default async function DashboardPage() {
  const user = await getAuthenticatedDeveloper();
  if (!user) {
    redirect("/login");
  }

  return (
    <DeveloperShell userEmail={user.email}>
      <DashboardClient />
    </DeveloperShell>
  );
}
