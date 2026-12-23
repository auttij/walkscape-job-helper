// The data of the page in the shape that the page shows: names in place of
// ids, sorted, and with the ids of the in-game export.
import {
  difficultyColumn,
  exportId,
  factionLevel,
  isUnlocked,
  QUALITIES,
} from "../core/index.js";
import type { Offer, Quality } from "../core/index.js";
import type { JobCheck, PageData } from "../data/pageData.js";
import { itemType } from "./groups.js";
import type { ItemType } from "./groups.js";

export interface FactionView {
  exportId: string;
  name: string;
  icon: string;
  breakpoints: number[];
  boards: BoardView[];
}

export interface BoardView {
  id: string;
  name: string;
  jobs: JobView[];
}

/** One difficulty of one board. */
export interface JobView {
  /** The same as `jobKey` of its offers. */
  key: string;
  board: string;
  faction: FactionView;
  column: number;
  requiredLevel: number;
}

export interface OfferView extends Offer {
  jobKey: string;
  boardName: string;
  column: number;
}

export interface ItemView {
  id: string;
  exportId: string;
  name: string;
  icon: string;
  type: ItemType | null;
  /** The fixed quality of loot gear. */
  quality: Quality | null;
  skills: string[];
  recipeSkills: string[];
  activities: { name: string; skills: string[] }[];
  chests: string[];
  offers: OfferView[];
}

export interface PageModel {
  version: string;
  builtAt: string;
  /** Null if the check was not done. */
  jobCheck: JobCheck | null;
  factions: FactionView[];
  jobs: JobView[];
  /** Skills that give an item. */
  skills: string[];
  items: ItemView[];
}

/** Ids of the API have no slash. */
const jobKey = (board: string, difficulty: string): string => `${board}/${difficulty}`;

const column = (difficulty: string): number => {
  const index = difficultyColumn(difficulty);
  if (index === null) throw new Error(`Unknown difficulty: ${difficulty}`);
  return index;
};

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

const makeFactions = (data: PageData): FactionView[] =>
  data.factions
    .map(({ id, name, icon, breakpoints }) => {
      const faction: FactionView = { exportId: exportId(name), name, icon, breakpoints, boards: [] };
      faction.boards = data.boards
        .filter((board) => board.faction === id)
        .map((board) => ({
          id: board.id,
          name: board.name.replace(/( combined)? job board$/i, ""),
          jobs: board.difficulties.map((difficulty) => ({
            key: jobKey(board.id, difficulty.id),
            board: board.id,
            faction,
            column: column(difficulty.id),
            requiredLevel: difficulty.requiredLevel,
          })),
        }))
        .sort(byName);
      return faction;
    })
    .sort((a, b) => b.breakpoints.length - a.breakpoints.length || byName(a, b));

export const makeModel = (data: PageData): PageModel => {
  const factions = makeFactions(data);
  const boards = factions.flatMap((faction) => faction.boards);
  const boardIndex = new Map(boards.map(({ id }, index) => [id, index]));
  const skillNames = (ids: string[]) => ids.map((id) => data.skills[id] ?? id);
  const qualityIndex = ({ quality }: Offer) => (quality === null ? -1 : QUALITIES.indexOf(quality));

  const items = data.items
    .map((item): ItemView => ({
      id: item.id,
      exportId: exportId(item.name),
      name: item.name,
      icon: item.icon,
      type: itemType(item),
      quality: item.quality,
      skills: skillNames(item.source.skills),
      recipeSkills: skillNames(item.source.recipeSkills),
      activities: item.source.activities.map(({ activity, skills }) => ({
        name: data.activities[activity] ?? activity,
        skills: skillNames(skills),
      })),
      chests: item.source.chests.map((id) => data.chests[id] ?? id).sort((a, b) => a.localeCompare(b)),
      offers: item.offers
        .map((offer) => ({
          ...offer,
          jobKey: jobKey(offer.board, offer.difficulty),
          boardName: boards[boardIndex.get(offer.board)!]!.name,
          column: column(offer.difficulty),
        }))
        .sort(
          (a, b) =>
            boardIndex.get(a.board)! - boardIndex.get(b.board)! ||
            a.column - b.column ||
            Number(a.bonus) - Number(b.bonus) ||
            Number(a.fine) - Number(b.fine) ||
            qualityIndex(a) - qualityIndex(b),
        ),
    }))
    .sort(byName);

  return {
    version: data.version,
    builtAt: data.builtAt,
    jobCheck: data.jobCheck,
    factions,
    jobs: boards.flatMap((board) => board.jobs),
    skills: [...new Set(items.flatMap((item) => item.skills))].sort((a, b) => a.localeCompare(b)),
    items,
  };
};

/** What the player chose in the table of boards and difficulties. */
export interface Selection {
  /** Export id of a faction to reputation. A faction that is not here has the highest level. */
  reputation: Map<string, number>;
  /** Keys of the jobs that are switched off. */
  offJobs: Set<string>;
  /** Ids of the boards that are switched off. They keep their `offJobs`. */
  offBoards: Set<string>;
}

export const reputationOf = ({ reputation }: Selection, faction: FactionView): number =>
  reputation.get(faction.exportId) ?? faction.breakpoints.at(-1) ?? 0;

export const levelOf = (selection: Selection, faction: FactionView): number =>
  factionLevel(faction.breakpoints, reputationOf(selection, faction));

export const isJobUnlocked = (selection: Selection, job: JobView): boolean =>
  isUnlocked(job, levelOf(selection, job.faction));

/** Unlocked and not switched off. Its board can still be off. */
export const isJobWanted = (selection: Selection, job: JobView): boolean =>
  isJobUnlocked(selection, job) && !selection.offJobs.has(job.key);

export const isJobShown = (selection: Selection, job: JobView): boolean =>
  isJobWanted(selection, job) && !selection.offBoards.has(job.board);

/** Switches the jobs off if all of them are on, otherwise on. */
export const toggleJobs = (selection: Selection, jobs: JobView[]): void => {
  const allOn = jobs.every((job) => isJobWanted(selection, job));
  for (const { key } of jobs) {
    if (allOn) selection.offJobs.add(key);
    else selection.offJobs.delete(key);
  }
};

/** Names of the boards that have only bonus jobs in the easy column. */
export const bonusOnlyBoards = ({ items }: Pick<PageModel, "items">): string[] => {
  const easy = items.flatMap(({ offers }) => offers.filter((offer) => offer.column === 0));
  const normal = new Set(easy.filter(({ bonus }) => !bonus).map(({ board }) => board));
  return [...new Set(easy.filter(({ board }) => !normal.has(board)).map(({ boardName }) => boardName))];
};
