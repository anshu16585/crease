import { z } from "zod";

/** BR-FOUND-11: 1–80 characters after trimming. */
export const fullNameSchema = z.string().trim().min(1).max(80);

/**
 * Setup claim input. The database checks it, code first and fields last
 * (S2 step 2), so the app passes it on unchanged.
 */
export type ClaimInput = { code: string; name: string; league: string; season: string };
