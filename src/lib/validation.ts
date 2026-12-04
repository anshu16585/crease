import { z } from "zod";

/** BR-FOUND-11: 1–80 characters after trimming. */
export const fullNameSchema = z.string().trim().min(1).max(80);

/**
 * Setup claim input. Only the shape is checked here: the database checks the
 * code before the fields (S2 step 2), so checking lengths first would change
 * which error a caller sees. The cap just bounds what is sent.
 */
export const claimInputSchema = z.strictObject({
  code: z.string().max(200),
  name: z.string().max(200),
  league: z.string().max(200),
  season: z.string().max(200),
});

export type ClaimInput = z.infer<typeof claimInputSchema>;

export const inviteTokenSchema = z.string().min(1).max(200);
