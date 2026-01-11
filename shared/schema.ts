import { z } from "zod";

export const gigSchema = z.object({
  id: z.string().optional(),

  artist: z.string().min(1, "Artist is required"),

  // ✅ NEW: optional MusicBrainz artist id (UUID)
  artistMbid: z.string().uuid().optional(),

  venue: z.string().min(1, "Venue is required"),
  city: z.string().min(1, "City is required"),

  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),

  rating: z.number().min(1).max(5).optional(),
  notes: z.string().optional(),

  externalSource: z.string().optional(),
  externalId: z.string().optional(),
});

export const insertGigSchema = gigSchema.omit({ id: true });

export type Gig = z.infer<typeof gigSchema>;
export type InsertGig = z.infer<typeof insertGigSchema>;
