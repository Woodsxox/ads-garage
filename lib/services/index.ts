import type { IntegrationsApi, ProjectsRepository } from "@/lib/services/contracts";
import { apiIntegrations, apiProjects } from "@/lib/services/api";

/** Service wiring: the only file that decides where data comes from. It is the Ads Garage API. */
export const projectsService: ProjectsRepository = apiProjects;
export const integrationsService: IntegrationsApi = apiIntegrations;
