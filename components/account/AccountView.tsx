"use client";

import Link from "next/link";
import { AuthForm } from "@/components/account/AuthForm";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { useMyProjects, usePlan, useSession } from "@/lib/account/data";
import { signOut } from "@/lib/account/session";

const PLAN_NAMES = { starter: "Starter", pro: "Pro", ultra: "Ultra" } as const;

/** Sign in or create an account; once signed in, the account's plan and what it allows. */
export function AccountView() {
  const session = useSession();
  const plan = usePlan();
  const projects = useMyProjects();

  if (session.status === "loading") {
    return <p className="mx-auto max-w-[1100px] px-4 py-16 font-mono text-[11px] uppercase tracking-[0.04em] text-chalk/50 sm:px-6">Loading your account…</p>;
  }

  if (session.status === "signed-out") {
    return (
      <div className="mx-auto grid max-w-[1100px] gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1fr_420px]">
        <PageHeader eyebrow="Account" title="Your Ads Garage account">
          Save your designs to your account and open them on any device. Starter is free. Pro and Ultra add premium
          formats and publishing to ad platforms.
        </PageHeader>
        <div className="rounded-xl bg-bay-wall p-6">
          {session.notice ? <p className="mb-4 rounded-lg border border-white/10 p-3 font-body text-sm text-chalk/75">{session.notice}</p> : null}
          <AuthForm />
        </div>
      </div>
    );
  }

  const user = session.user!;
  const limits = plan.limits;
  const used = projects.data?.length ?? 0;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-16 pt-10 sm:px-6">
      <PageHeader
        eyebrow="Account"
        title={user.displayName ? `Hi, ${user.displayName}` : "Your account"}
        actions={
          <Button variant="ghost" onClick={() => void signOut()}>
            Sign out
          </Button>
        }
      >
        Signed in as {user.email}.
      </PageHeader>

      <div className="grid gap-px hairlines md:grid-cols-3">
        <div className="flex flex-col gap-3 bg-bay-floor p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-chalk/50">Plan</p>
          <div className="flex items-center gap-3">
            <span className="font-display text-4xl font-medium">{plan.loading ? "…" : PLAN_NAMES[plan.planId]}</span>
            {plan.data?.subscription && plan.planId !== "starter" ? <Pill dot="good">{plan.data.subscription.status}</Pill> : null}
          </div>
          <ButtonLink href="/plans" variant="secondary" size="sm" className="self-start">
            {plan.planId === "starter" ? "See Pro and Ultra" : "Compare plans"}
          </ButtonLink>
        </div>
        <div className="flex flex-col gap-3 bg-bay-floor p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-chalk/50">Saved designs</p>
          <p className="font-display text-4xl font-medium">
            {projects.loading ? "…" : used} <span className="text-xl text-chalk/45">of {limits.maxProjects}</span>
          </p>
          <ButtonLink href="/projects" variant="secondary" size="sm" className="self-start">
            Open My ads
          </ButtonLink>
        </div>
        <div className="flex flex-col gap-3 bg-bay-floor p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-chalk/50">What your plan includes</p>
          <ul className="flex flex-col gap-1.5 font-body text-sm text-chalk/80">
            <Feature on>Up to {limits.maxProjects} saved designs</Feature>
            <Feature on={limits.proFormats}>Premium formats (half page, billboard, story, video poster)</Feature>
            <Feature on>{limits.aiCreditsPerMonth} AI credits a month</Feature>
            <Feature on={limits.publishing}>
              Publish to ad platforms{limits.publishing ? ` (up to ${limits.maxConnectedAccounts} accounts)` : ""}
            </Feature>
          </ul>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/create">
          <Icon name="plus" size={14} /> Create an ad
        </ButtonLink>
        {limits.publishing ? (
          <ButtonLink href="/integrations" variant="ghost">
            Publish to a platform
          </ButtonLink>
        ) : null}
        {user.role === "admin" ? (
          <Link href="/admin" className="inline-flex items-center gap-1.5 self-center font-mono text-[11px] uppercase tracking-[0.04em] text-hazard hover:underline">
            Admin dashboard <Icon name="arrowRight" size={12} />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function Feature({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-start gap-2 ${on ? "" : "text-chalk/40"}`}>
      <Icon name={on ? "check" : "lock"} size={14} className={`mt-0.5 shrink-0 ${on ? "text-torque" : ""}`} />
      {children}
    </li>
  );
}
