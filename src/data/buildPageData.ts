import type { Logger } from "pino";
import { boardOffers, difficultyColumn, itemSources } from "../core/index.js";
import type { ItemSource } from "../core/index.js";
import type { GameDataSource } from "../source/GameDataSource.js";
import {
  activityRowSchema,
  factionRowSchema,
  itemRowSchema,
  jobBoardRowSchema,
  lootTableRowSchema,
  parseRows,
  recipeRowSchema,
  reputationRowSchema,
  skillRowSchema,
} from "./apiRows.js";
import { fetchDetailedRows, searchRows } from "./fetchRows.js";
import { fetchIcons } from "./icons.js";
import { checkLiveJobs } from "./jobCheck.js";
import type { PageData, PageItem } from "./pageData.js";

/** Types that jobs ask for, and chests. */
const ITEM_TYPES = ["material", "consumable", "crafted", "loot", "container"];

/** The game data has gaps, so no page can be made from it. */
export class DataBuildError extends Error {
  constructor(readonly problems: string[]) {
    super(`The data is not complete:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "DataBuildError";
  }
}

const fetchAll = async (source: GameDataSource) => {
  const [{ version }, document] = await Promise.all([source.getVersion(), source.getOpenApiDocument()]);
  const [boards, factions, levels, skills, recipes, activities, lootTables, items] = await Promise.all([
    fetchDetailedRows(source, document, "job_boards", "faction", jobBoardRowSchema),
    source.getList("factions").then((json) => parseRows(json, factionRowSchema, "/factions")),
    searchRows(source, "rewards", "type", ["factionReputation"], reputationRowSchema),
    source.getList("skills").then((json) => parseRows(json, skillRowSchema, "/skills")),
    fetchDetailedRows(source, document, "recipes", "relatedSkills", recipeRowSchema),
    fetchDetailedRows(source, document, "activities", "relatedSkillsList", activityRowSchema),
    fetchDetailedRows(source, document, "loot_tables", "category", lootTableRowSchema),
    searchRows(source, "items", "type", ITEM_TYPES, itemRowSchema),
  ]);
  return { version, boards, factions, levels, skills, recipes, activities, lootTables, items };
};

const hasSource = ({ recipeSkills, activities, chests }: ItemSource): boolean =>
  recipeSkills.length + activities.length + chests.length > 0;

/** Names of the used ids, so that the page does not get rows it does not need. */
const usedNames = (rows: { id: string; name: string }[], used: string[]): Record<string, string> => {
  const ids = new Set(used);
  return Object.fromEntries(rows.filter(({ id }) => ids.has(id)).map(({ id, name }) => [id, name]));
};

/**
 * Fetches the data and runs the calculations. Throws a DataBuildError that
 * lists every gap, so that no file with missing parts is written.
 */
export const buildPageData = async (
  source: GameDataSource,
  logger: Logger,
  now: Date = new Date(),
): Promise<PageData> => {
  const data = await fetchAll(source);
  const problems: string[] = [];
  if (!data.boards.length) problems.push("there are no job boards");
  const difficulties = new Set(data.boards.flatMap((board) => board.difficulties.map(({ id }) => id)));
  for (const id of difficulties) {
    // The page has no column for it, so its jobs would be left out.
    if (difficultyColumn(id) === null) problems.push(`a job board has an unknown difficulty: ${id}`);
  }

  const itemsById = new Map(data.items.map((item) => [item.id, item]));
  const goalItems = [...new Set(data.boards.flatMap((board) => board.goals.map((goal) => goal.item)))];
  const items = goalItems.flatMap((id) => {
    const item = itemsById.get(id);
    if (!item) problems.push(`a job goal has an unknown item: ${id}`);
    return item ? [item] : [];
  });

  for (const { id, type, quality } of items) {
    if (type === "loot" && quality === null) problems.push(`loot gear has no quality: ${id}`);
  }

  const sources = itemSources(items, { ...data, chests: data.items });
  for (const [id, itemSource] of sources) {
    if (!hasSource(itemSource)) problems.push(`an item has no source: ${id}`);
  }

  const boardFactions = new Set(data.boards.map(({ faction }) => faction));
  const factions = data.factions.filter(({ id }) => boardFactions.has(id));
  const breakpoints = (faction: string) =>
    data.levels
      .filter((level) => level.faction === faction)
      .map(({ requiredReputation }) => requiredReputation)
      .sort((a, b) => a - b);
  for (const id of boardFactions) {
    if (!factions.some((faction) => faction.id === id)) problems.push(`a job board has an unknown faction: ${id}`);
    if (!breakpoints(id).length) problems.push(`a faction with a job board has no levels: ${id}`);
  }
  if (problems.length) throw new DataBuildError(problems);

  const icons = await fetchIcons(
    source,
    [...items.map(({ icon }) => icon), ...factions.map(({ smallIcon }) => smallIcon)],
    logger,
  );
  const offers = data.boards.flatMap(boardOffers);
  const usedSources = [...sources.values()];
  const pageItems = items.map(
    ({ id, name, type, gearType, keywords, quality, icon }): PageItem => ({
      id,
      name,
      type,
      gearType: gearType ?? null,
      keywords: keywords ?? [],
      quality: type === "loot" ? quality : null,
      icon: icons.get(icon)!,
      source: sources.get(id)!,
      offers: offers.filter((offer) => offer.item === id),
    }),
  );

  return {
    version: data.version,
    builtAt: now.toISOString(),
    skills: Object.fromEntries(data.skills.map(({ id, name }) => [id, name])),
    factions: factions.map(({ id, name, smallIcon }) => ({
      id,
      name,
      icon: icons.get(smallIcon)!,
      breakpoints: breakpoints(id),
    })),
    boards: data.boards.map(({ id, name, faction, difficulties }) => ({
      id,
      name,
      faction,
      difficulties: difficulties.map(({ id, requiredLevel }) => ({ id, requiredLevel })),
    })),
    activities: usedNames(data.activities, usedSources.flatMap((s) => s.activities.map((a) => a.activity))),
    chests: usedNames(data.items, usedSources.flatMap((s) => s.chests)),
    items: pageItems,
    ...checkLiveJobs(await source.getJobs(), pageItems, logger, now),
  };
};
