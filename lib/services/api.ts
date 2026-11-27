import { KEYS, invalidate, setCached } from "@/lib/account/data";
import { api } from "@/lib/account/session";
import type { Campaign, ConnectedAccount } from "@/lib/domain/types";
import type { AdDesign } from "@/lib/studio/model";
import type { IntegrationsApi, ProjectsRepository } from "./contracts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids minted in the browser (`design-…`) belong to designs the server has not seen yet. */
export const isSavedId = (id: string): boolean => UUID.test(id);

type ProjectList = { items: AdDesign[] };
const upsert = (design: AdDesign) => (current: ProjectList | null): ProjectList => {
  const items = (current?.items ?? []).filter((p) => p.id !== design.id);
  return { ...current, items: [design, ...items] };
};

export const apiProjects: ProjectsRepository = {
  async save(design) {
    const saved = isSavedId(design.id)
      ? await api<AdDesign>(`/projects/${design.id}`, { method: "PUT", body: design })
      : await api<AdDesign>("/projects", { method: "POST", body: design });
    setCached<ProjectList>(KEYS.projects, upsert(saved));
    setCached<AdDesign>(`project:${saved.id}`, () => saved);
    return saved;
  },
  async remove(id) {
    await api<void>(`/projects/${id}`, { method: "DELETE" });
    setCached<ProjectList>(KEYS.projects, (current) => ({ ...current, items: (current?.items ?? []).filter((p) => p.id !== id) }));
    invalidate(`project:${id}`);
  },
  async duplicate(id) {
    const copy = await api<AdDesign>(`/projects/${id}/duplicate`, { method: "POST" });
    setCached<ProjectList>(KEYS.projects, upsert(copy));
    setCached<AdDesign>(`project:${copy.id}`, () => copy);
    return copy;
  },
};

export const apiIntegrations: IntegrationsApi = {
  async connect(platformId) {
    const account = await api<ConnectedAccount>(`/integrations/accounts/${platformId}/connect`, { method: "POST" });
    setCached<ConnectedAccount[]>(KEYS.accounts, (current) => [...(current ?? []).filter((a) => a.platformId !== platformId), account]);
    return account;
  },
  async disconnect(platformId) {
    await api<void>(`/integrations/accounts/${platformId}`, { method: "DELETE" });
    setCached<ConnectedAccount[]>(KEYS.accounts, (current) => (current ?? []).filter((a) => a.platformId !== platformId));
  },
  async submitCampaign({ design, ...input }) {
    const campaign = await api<Campaign>("/integrations/campaigns", { method: "POST", body: { projectId: design.id, ...input } });
    setCached<Campaign[]>(KEYS.campaigns, (current) => [campaign, ...(current ?? [])]);
    invalidate(KEYS.campaigns);
    return campaign;
  },
};
