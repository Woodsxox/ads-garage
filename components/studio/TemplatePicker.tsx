"use client";

import { DesignCanvas } from "@/components/studio/DesignCanvas";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { TILE_GRID } from "@/components/ui/tile";
import { TEMPLATES, type StudioTemplate, instantiateTemplate } from "@/lib/demo/templates";
import { planAtLeast, usePlan } from "@/lib/account/data";

const PREVIEW_NOW = "2026-01-01T00:00:00.000Z";
const BOX = { w: 280, h: 190 };

function Thumb({ template }: { template: StudioTemplate }) {
  const design = instantiateTemplate(template, { id: `preview-${template.id}`, now: PREVIEW_NOW });
  const scale = Math.min(BOX.w / design.width, BOX.h / design.height);
  return (
    <div className="grid h-[240px] place-items-center p-4">
      <DesignCanvas design={design} scale={scale} />
    </div>
  );
}

export function TemplatePicker({ onPick }: { onPick: (template: StudioTemplate) => void }) {
  const { planId, signedIn } = usePlan();
  const pro = planAtLeast(planId, "pro");

  return (
    <div className="mx-auto max-w-[1800px] px-4 pb-8 pt-10 sm:px-6">
      <PageHeader
        eyebrow={`Create · ${TEMPLATES.length} templates`}
        title="Start a new ad"
        actions={
          <ButtonLink href="/projects" variant="ghost">
            Open a saved design
          </ButtonLink>
        }
      >
        Pick a template. Everything is editable: text, images, buttons, colors and size. Designs save to your account
        and export as PNG, HTML, JSON or code.
      </PageHeader>

      <p className="mb-6 font-body text-xs text-chalk/55">
        {pro ? (
          <span className="font-mono text-[11px] uppercase tracking-[0.04em] text-torque">Your plan includes the Pro templates</span>
        ) : (
          <>
            Templates marked Pro need the Pro plan.{" "}
            <a href="/plans" className="text-hazard underline underline-offset-2">
              {signedIn ? "See plans" : "Compare plans"}
            </a>
          </>
        )}
      </p>

      <ul className={`${TILE_GRID} sm:grid-cols-2 lg:grid-cols-3`}>
        {TEMPLATES.map((template) => {
          const locked = template.pro && !pro;
          return (
            <li key={template.id} className="flex flex-col bg-bay-floor transition-colors hover:bg-bay-wall">
              <div className={locked ? "opacity-40" : ""}>
                <Thumb template={template} />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-2xl font-medium leading-tight">{template.name}</h2>
                  {template.pro ? (
                    <Pill dot="accent" className="shrink-0">
                      <Icon name={locked ? "lock" : "zap"} size={10} /> Pro
                    </Pill>
                  ) : null}
                </div>
                <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-chalk/50">{template.formatId.replace("x", "×")}</p>
                <p className="font-body text-sm leading-6 text-chalk/60">{template.description}</p>
                <div className="mt-auto pt-3">
                  {locked ? (
                    <ButtonLink href="/plans" variant="ghost" size="sm">
                      <Icon name="lock" size={12} /> Needs Pro
                    </ButtonLink>
                  ) : (
                    <Button size="sm" onClick={() => onPick(template)}>
                      Use template <Icon name="arrowRight" size={13} />
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
