import { z } from "zod";
import { QUALITIES } from "../core/index.js";

/**
 * The fields of tools API rows that the tool reads. Other fields are dropped
 * unchecked, so an API addition does not break the build.
 */

const id = z.string().min(1);
const name = z.string().min(1);
const icon = z.string().min(1);
const byQuality = z.partialRecord(z.enum(QUALITIES), z.number());

/** The API describes it as nullable, but a job needs one. */
const difficultyId = z
  .string()
  .nullable()
  .transform((value, context) => {
    if (value !== null) return value;
    context.addIssue("a difficulty has no id");
    return z.NEVER;
  });

const lootTableRollSchema = z.object({
  rollAmount: z.number(),
  tables: z.array(id),
});

const lootTableRowsSchema = z
  .array(
    z.object({
      rowItemID: z.string().nullable(),
      rowWeight: z.number(),
      rowMinimumAmount: z.number(),
      rowMaximumAmount: z.number(),
    }),
  )
  .nullable();

export const listRowSchema = z.object({ id });

export const jobBoardRowSchema = z.object({
  id,
  name,
  faction: id,
  difficulties: z.array(
    z.object({
      id: difficultyId,
      requiredLevel: z.number(),
      targetValue: z.number(),
      guaranteedValue: z.number(),
      bonusValue: z.number(),
      jobsPerWeek: z.number(),
      bonusJobsPerWeek: z.number(),
      qualityChances: byQuality,
    }),
  ),
  goals: z.array(
    z.object({
      item: id,
      value: z.number().positive(),
      difficulties: z.array(difficultyId),
      qualityValueMultipliers: byQuality.nullable(),
      fineChance: z.number().min(0).max(1),
      fineValueMultiplier: z.number().nullable(),
    }),
  ),
});

export const factionRowSchema = z.object({ id, name, smallIcon: icon });

/** A `/rewards` row with the type `factionReputation`. */
export const reputationRowSchema = z.object({
  id,
  faction: id,
  requiredReputation: z.number(),
});

export const skillRowSchema = z.object({ id, name });

export const recipeRowSchema = z.object({
  id,
  relatedSkills: z.array(id),
  itemRewards: z.record(z.string(), z.number()),
});

export const activityRowSchema = z.object({
  id,
  name,
  relatedSkillsList: z.array(id),
  workRequired: z.number().nullable(),
  tables: z.array(lootTableRollSchema).nullable(),
});

export const lootTableRowSchema = z.object({
  id,
  noDropChance: z.number(),
  tableRows: lootTableRowsSchema,
  subTables: z.array(z.object({ tableRows: lootTableRowsSchema })).nullable(),
});

export const itemRowSchema = z.object({
  id,
  name,
  icon,
  type: z.string().min(1),
  quality: z.enum(QUALITIES).nullable(),
  /** Crafted items and loot gear. */
  gearType: z.string().nullable().optional(),
  keywords: z.array(z.string()).nullable().optional(),
  /** Chests. */
  tables: z.array(lootTableRollSchema).nullable().optional(),
});

const liveJobOption = z.object({
  item: z.object({ id: z.string().nullable(), quality: z.string().nullable(), tag: z.string().nullable() }),
  quantity: z.number(),
});

/** `/jobs`. It is one object, not a list. */
export const jobsWeekSchema = z.object({
  weekIndex: z.number(),
  endsAt: z.iso.datetime({ offset: true }),
  jobs: z.array(
    z.object({
      id: z.number(),
      board: z.string().nullable(),
      difficulty: z.string().nullable(),
      bonus: z.boolean(),
      goals: z.array(liveJobOption.extend({ alternatives: z.array(liveJobOption) })),
    }),
  ),
});

export type ItemRow = z.infer<typeof itemRowSchema>;

/** A tools API response that does not match what the builder needs. */
export class ApiShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiShapeError";
  }
}

/**
 * Parses a response. The error names the resource and the field paths, with
 * the index of a row, never the values: those are game data.
 */
export const parseResponse = <T>(json: unknown, schema: z.ZodType<T>, what: string): T => {
  const result = schema.safeParse(json);
  if (!result.success) {
    const where = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new ApiShapeError(`tools API ${what} has an unexpected shape: ${where}`);
  }
  return result.data;
};

/** Parses a response that is a list of rows. */
export const parseRows = <T>(json: unknown, schema: z.ZodType<T>, what: string): T[] =>
  parseResponse(json, z.array(schema), what);
