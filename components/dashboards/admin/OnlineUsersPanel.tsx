"use client";

import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { SectionCard } from "@/components/dashboards/SectionCard";
import { Badge, Button, DataTable, type DataTableColumn } from "@/components/ui";
import { getOnlineUsers, type OnlineUser, type OnlineUsersResponse } from "@/lib/api/admin/admin.api";

const columns: DataTableColumn<OnlineUser>[] = [
  {
    id: "name", header: "User",
    accessor: (row) => <div>
      <p className="font-medium text-foreground">{row.name}</p>
      <p className="text-sm text-muted-foreground">@{row.username}</p>
    </div>,
  },
  {
    id: "email", header: "Email",
    accessor: (row) => <span className="break-all text-sm">{row.email}</span>,
  },
  {
    id: "role", header: "Role",
    accessor: (row) => <Badge variant="success">{row.role === "mod" ? "Moderator" : row.role === "admin" ? "Admin" : "User"}</Badge>,
  },
  {
    id: "lastSeenAt", header: "Last seen",
    accessor: (row) => <time dateTime={row.lastSeenAt} className="text-sm text-muted-foreground">
      {new Date(row.lastSeenAt).toLocaleTimeString()}
    </time>,
  },
];

export default function OnlineUsersPanel() {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<OnlineUsersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;
    const load = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      setIsLoading(true);
      try {
        const result = await getOnlineUsers(page, controller.signal);
        if (controller.signal.aborted) return;
        if (page > Math.max(1, result.pagination.totalPages)) {
          setPage(Math.max(1, result.pagination.totalPages));
          return;
        }
        setData(result);
        setError(null);
      } catch {
        if (!controller.signal.aborted) {
          setData(null);
          setError("Could not load online users. Refresh to try again.");
        }
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    void load();
    const interval = window.setInterval(load, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [page, refresh]);

  return <div className="mt-8 space-y-6">
    <SectionCard
      title={`Online Users${data ? ` (${data.pagination.total})` : ""}`}
      description="Signed-in accounts seen on this website in the last 90 seconds. Each account appears once across devices. Refreshes every 15 seconds."
      icon={<Activity size={20} />}
      onRefresh={() => setRefresh((value) => value + 1)}
      isLoading={isLoading}
    >
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <>
        {data?.summary && <div className="mb-5 space-y-3">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              ["Connected browsers", data.summary.onlineBrowsers],
              ["Signed-in accounts", data.summary.onlineAccounts],
              ["Browsers without account identity", data.summary.unidentifiedBrowsers],
            ].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-secondary/40 p-4">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold text-foreground">{value}</dd>
            </div>)}
          </dl>
          <p className="text-sm text-muted-foreground">
            The public online count measures browsers, including guests and multiple devices.
            Emails below belong to verified signed-in accounts. Browsers without an account identity cannot be matched to an email.
          </p>
        </div>}
        {data && <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
          Updated {new Date(data.asOf).toLocaleTimeString()}
        </p>}
        <DataTable
          columns={columns}
          data={data?.users ?? []}
          isLoading={isLoading && !data}
          paginated={false}
          searchable={false}
          emptyTitle="No signed-in users online"
          emptyDescription="Accounts appear here when they visit the website while signed in."
        />
        {data && data.pagination.totalPages > 1 && <div className="mt-5 flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1 || isLoading} onClick={() => setPage((value) => value - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {data.pagination.page} of {data.pagination.totalPages}</span>
          <Button variant="outline" size="sm" disabled={!data.pagination.hasMore || isLoading} onClick={() => setPage((value) => value + 1)}>Next</Button>
        </div>}
      </>}
    </SectionCard>
  </div>;
}
