import { ClientPortalView } from "@/components/client/ClientPortalView";

export default async function ClientPortalPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <ClientPortalView code={code} />;
}

