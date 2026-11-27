"use client";

import { useDeferredValue, useState } from "react";
import { api, ApiError } from "@/lib/admin/api";
import { Icon } from "@/components/ui/Icon";
import { formatCount, formatDateTime, humanize } from "@/lib/admin/format";
import { useAdminQuery } from "@/lib/admin/hooks";
import type { AdminUserRow, PlanId, UserPage } from "@/lib/admin/types";
import { DataTable } from "../charts";
import { Card, ErrorPanel, Loading, PageTitle, Skeleton, Tag } from "../ui";

const PAGE_SIZE = 25;

export function UsersView() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(q.trim());
  const query = useAdminQuery<UserPage>(`/admin/users?page=${page}&pageSize=${PAGE_SIZE}${deferred ? `&q=${encodeURIComponent(deferred)}` : ""}`);
  const data = query.data;

  if (query.error) return <ErrorPanel error={query.error} onRetry={query.reload} />;
  if (!data) return <Skeleton rows={2} />;
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <Loading loading={query.loading}>
      <PageTitle title="Users" description="Every account, newest first, with its plan and what it has made." />
      <Card
        title={`${formatCount(data.total)} accounts`}
        actions={
          <label className="relative">
            <span className="sr-only">Search by email</span>
            <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by email"
              className="w-56 rounded-lg border border-white/12 bg-[#101010] py-1.5 pl-8 pr-3 text-[13px] text-[var(--ink)] outline-none placeholder:text-white/30 focus:border-[var(--accent)]/70"
            />
          </label>
        }
      >
        {data.items.length === 0 ? (
          <p className="py-6 text-[13px] text-[var(--ink-muted)]">No accounts match that search.</p>
        ) : (
          <DataTable
            caption="Accounts"
            columns={[
              { key: "account", label: "Account" },
              { key: "plan", label: "Plan" },
              { key: "joined", label: "Joined" },
              { key: "designs", label: "Designs", numeric: true },
              { key: "campaigns", label: "Campaigns", numeric: true },
              { key: "ai", label: "AI credits this month", numeric: true },
            ]}
            rows={data.items.map((u) => ({
              account: (
                <div className="min-w-[200px]">
                  <div className="flex flex-wrap items-center gap-2 text-[var(--ink)]">
                    {u.displayName ?? u.email.split("@")[0]}
                    {u.role === "admin" ? <Tag tone="accent">Admin</Tag> : null}
                    {u.sample ? <Tag tone="sim">Sample</Tag> : null}
                  </div>
                  <div className="text-[12px] text-[var(--ink-muted)]">{u.email}</div>
                </div>
              ),
              plan: <PlanControl user={u} onChanged={query.reload} />,
              joined: <span className="whitespace-nowrap text-[var(--ink-secondary)]">{formatDateTime(u.createdAt)}</span>,
              designs: formatCount(u.designs),
              campaigns: formatCount(u.campaigns),
              ai: formatCount(u.aiCreditsThisMonth),
            }))}
          />
        )}
        <div className="mt-4 flex items-center justify-between text-[12.5px] text-[var(--ink-muted)]">
          <span>
            Page {data.page} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-full border border-white/12 px-3 py-1 hover:bg-white/5 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full border border-white/12 px-3 py-1 hover:bg-white/5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Card>
    </Loading>
  );
}

/**
 * The user's plan, and a picker to set it without payment (for testing, support and partners).
 * A plan paid through the billing provider can only be changed there, so it shows read-only.
 */
function PlanControl({ user, onChanged }: { user: AdminUserRow; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user.planSource === "paid") {
    return (
      <span className="inline-flex items-center gap-2">
        <Tag tone="good">{humanize(user.plan)}</Tag>
        <span className="text-[11.5px] text-[var(--ink-muted)]">Paid</span>
      </span>
    );
  }

  const change = async (plan: PlanId) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/users/${user.id}/plan`, { method: "PUT", body: { plan } });
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn't change the plan");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex items-center gap-2">
        <label>
          <span className="sr-only">Plan for {user.email}</span>
          <select
            value={user.plan}
            disabled={busy}
            onChange={(e) => void change(e.target.value as PlanId)}
            className="rounded-md border border-white/12 bg-[#101010] px-2 py-1 text-[12.5px] text-[var(--ink)] outline-none focus:border-[var(--accent)]/70 disabled:opacity-50"
          >
            <option value="starter">Starter</option>
            <option value="pro">Pro</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
        {user.planSource === "manual" ? <Tag tone="sim">Set by admin</Tag> : null}
      </span>
      {error ? <span className="text-[11.5px] text-[#ff8b8b]">{error}</span> : null}
    </span>
  );
}
