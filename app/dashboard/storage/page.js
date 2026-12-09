import { getCurrentUser } from "@/lib/supabase/server";
import { listConnectionsForUser } from "@/lib/storage/connections";
import { getAppUrl } from "@/lib/env";
import { PageHeader } from "@/components/ui/primitives";
import { StorageSettings } from "@/components/dashboard/storage-settings";

export const metadata = { title: "Storage" };

export default async function StoragePage() {
  const { user } = await getCurrentUser();
  const connections = await listConnectionsForUser(user.id);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Storage"
        description="Bring your own storage. Uploads go straight into your bucket; DropTogether only keeps file details."
      />
      <StorageSettings initialConnections={connections} appUrl={getAppUrl()} />
    </div>
  );
}
