import type { Campaign, ConnectedAccount, PlatformId } from "@/lib/domain/types";
import type { AdDesign } from "@/lib/studio/model";

/**
 * The seam between the UI and the Ads Garage API (`ads-backend`). Components call these and the
 * hooks in `lib/account/data`; they never call `fetch` themselves. Every method needs a signed-in
 * user and rejects with an `ApiError` (from `lib/account/session`) that carries the server's `code`.
 */

export interface ProjectsRepository {
  /**
   * Saves a design to the user's account. A design that has never been saved gets a new id from
   * the server: use the returned design's id from then on.
   */
  save(design: AdDesign): Promise<AdDesign>;
  remove(id: string): Promise<void>;
  duplicate(id: string): Promise<AdDesign>;
}

export type CampaignInput = {
  /** A design saved to the account. */
  design: AdDesign;
  platformId: PlatformId;
  name: string;
  objective: Campaign["objective"];
  dailyBudget: number;
  startDate: string;
  endDate: string;
  audience: string;
};

export interface IntegrationsApi {
  /** Today the server's connector is a simulation; later this becomes the platform's OAuth step. */
  connect(platformId: PlatformId): Promise<ConnectedAccount>;
  disconnect(platformId: PlatformId): Promise<void>;
  submitCampaign(input: CampaignInput): Promise<Campaign>;
}
