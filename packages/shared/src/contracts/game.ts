import { z } from "zod";
import { filterContactInfo } from "../domain/pii/index.js";

export const GameNoteSubmissionSchema = z.object({
  note: z
    .string()
    .max(280, "Game note cannot exceed 280 characters")
    .refine((text) => filterContactInfo(text).isValid, {
      message: "Please keep contact details out of notes",
    }),
});
export type GameNoteSubmissionDto = z.infer<typeof GameNoteSubmissionSchema>;

export const CreateGameSchema = z
  .object({
    bookingId: z.string({ required_error: "bookingId is required" }).min(1),
    format: z.enum(["singles", "doubles"]).default("doubles"),
    playersWanted: z.number().int().min(1).max(7).default(3),
    minPlayersToPlay: z.number().int().min(2).max(8).optional(),
    levelMin: z.number().min(1).max(7).default(1),
    levelMax: z.number().min(1).max(7).default(7),
    costSplit: z.enum(["equal", "host_covers"]).default("equal"),
    joinMode: z.enum(["instant", "approval"]).default("instant"),
    dropCutoffHours: z
      .union([z.literal(2), z.literal(6), z.literal(12), z.literal(24), z.literal(48)])
      .default(24),
    note: z
      .string()
      .max(280, "Game note cannot exceed 280 characters")
      .optional()
      .refine((text) => !text || filterContactInfo(text).isValid, {
        message: "Please keep contact details out of notes",
      }),
    visibility: z.enum(["public", "link_only"]).default("public"),
  })
  .refine((data) => data.levelMin <= data.levelMax, {
    message: "Minimum level cannot exceed maximum level",
    path: ["levelMin"],
  })
  .refine(
    (data) => {
      const maxJoiners = data.format === "singles" ? 1 : 7;
      return data.playersWanted <= maxJoiners;
    },
    {
      message: "playersWanted must be 1 for singles and at most 7 for doubles",
      path: ["playersWanted"],
    }
  );
export type CreateGameDto = z.infer<typeof CreateGameSchema>;

export const UpdateGameSchema = z
  .object({
    playersWanted: z.number().int().min(1).max(7).optional(),
    minPlayersToPlay: z.number().int().min(2).max(8).optional(),
    levelMin: z.number().min(1).max(7).optional(),
    levelMax: z.number().min(1).max(7).optional(),
    joinMode: z.enum(["instant", "approval"]).optional(),
    dropCutoffHours: z
      .union([z.literal(2), z.literal(6), z.literal(12), z.literal(24), z.literal(48)])
      .optional(),
    note: z
      .string()
      .max(280, "Game note cannot exceed 280 characters")
      .optional()
      .refine((text) => !text || filterContactInfo(text).isValid, {
        message: "Please keep contact details out of notes",
      }),
    visibility: z.enum(["public", "link_only"]).optional(),
  })
  .refine(
    (data) =>
      data.levelMin === undefined ||
      data.levelMax === undefined ||
      data.levelMin <= data.levelMax,
    {
      message: "Minimum level cannot exceed maximum level",
      path: ["levelMin"],
    }
  );
export type UpdateGameDto = z.infer<typeof UpdateGameSchema>;

export const BrowseGamesQuerySchema = z.object({
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  radius: z.coerce.number().positive().max(50).default(10),
  fitsMe: z.coerce.boolean().optional(),
  levelMin: z.coerce.number().min(1).max(7).optional(),
  levelMax: z.coerce.number().min(1).max(7).optional(),
  date: z.string().optional(),
  format: z.enum(["singles", "doubles"]).optional(),
  clubId: z.string().optional(),
  maxPricePence: z.coerce.number().int().nonnegative().optional(),
  instantOnly: z.coerce.boolean().optional(),
});
export type BrowseGamesQueryDto = z.infer<typeof BrowseGamesQuerySchema>;
