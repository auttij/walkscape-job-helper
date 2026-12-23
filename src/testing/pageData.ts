import { boardOffers } from "../core/index.js";
import type { ItemSource, JobBoard, JobBoardDifficulty, JobBoardGoal, Offer } from "../core/index.js";
import type { PageData, PageItem } from "../data/pageData.js";

// All items, boards and values are made up.
const ICON =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const difficulty = (id: string, requiredLevel: number, targetValue: number): JobBoardDifficulty => ({
  id,
  requiredLevel,
  targetValue,
  guaranteedValue: 0,
  bonusValue: 50,
  jobsPerWeek: 4,
  bonusJobsPerWeek: 0,
  qualityChances: { common: 3, uncommon: 1 },
});

const goal = (item: string, value: number, part: Partial<JobBoardGoal> = {}): JobBoardGoal => ({
  item,
  value,
  difficulties: ["easy", "mediocre", "hard", "extreme"],
  qualityValueMultipliers: null,
  fineChance: 0,
  fineValueMultiplier: null,
  ...part,
});

const lamp = goal("lamp", 50, { qualityValueMultipliers: { common: 1, uncommon: 2, rare: 4 } });

const boards: (JobBoard & { name: string; faction: string })[] = [
  {
    id: "crater",
    name: "Crater job board",
    faction: "moon",
    difficulties: [difficulty("easy", 0, 100), difficulty("mediocre", 1, 200), difficulty("hard", 2, 400)],
    goals: [goal("pebble", 10, { fineChance: 0.25, fineValueMultiplier: 2 }), lamp],
  },
  {
    id: "dune",
    name: "Dune combined job board",
    faction: "moon",
    difficulties: [difficulty("easy", 0, 150), difficulty("mediocre", 1, 300)],
    goals: [goal("pebble", 10), goal("star_hat", 100)],
  },
  {
    id: "flare",
    name: "Flare job board",
    faction: "sun",
    difficulties: [{ ...difficulty("herberts-easy", 0, 50), bonusJobsPerWeek: 4 }],
    goals: [goal("soup", 20, { difficulties: ["herberts-easy"] })],
  },
];

const source = (part: Partial<ItemSource>): ItemSource => ({
  skills: [],
  recipeSkills: [],
  activities: [],
  chests: [],
  ...part,
});

const item = (id: string, name: string, type: string, part: Partial<PageItem>): PageItem => ({
  id,
  name,
  type,
  gearType: null,
  keywords: [],
  quality: null,
  icon: ICON,
  source: source({}),
  offers: boards.flatMap(boardOffers).filter((offer) => offer.item === id),
  ...part,
});

const liveOffer = (part: Pick<Offer, "board" | "difficulty" | "item" | "amount"> & Partial<Offer>): Offer => ({
  bonus: false,
  quality: null,
  fine: false,
  chance: 1,
  alternatives: [],
  ...part,
});

/** Data with two factions, three boards and four items. */
export const makePageData = (): PageData => ({
  version: "test-1",
  builtAt: "2000-01-02T03:04:05.000Z",
  skills: { digging: "Digging", diving: "Diving", glasswork: "Glasswork", cooking: "Cooking" },
  factions: [
    { id: "sun", name: "Sun Club", icon: ICON, breakpoints: [10] },
    { id: "moon", name: "Moon's Guild", icon: ICON, breakpoints: [30, 70] },
  ],
  boards: boards.map(({ id, name, faction, difficulties }) => ({ id, name, faction, difficulties })),
  activities: { dig: "Dig a hole", dive: "Dive" },
  chests: { star_box: "Star box" },
  jobCheck: { week: 9, matches: 12, mismatches: 0, checkedAt: "2000-01-02T03:04:05.000Z" },
  week: {
    // The tests of the page use the real time, so the week must not end.
    endsAt: "2999-01-03T00:00:00.000Z",
    offers: [
      liveOffer({ board: "dune", difficulty: "mediocre", item: "pebble", amount: 30 }),
      liveOffer({ board: "crater", difficulty: "easy", item: "pebble", amount: 5, fine: true }),
      liveOffer({ board: "crater", difficulty: "hard", item: "lamp", amount: 4, quality: "uncommon" }),
    ],
  },
  items: [
    item("star_hat", "Star hat", "loot", {
      gearType: "head",
      quality: "epic",
      source: source({ chests: ["star_box"], activities: [{ activity: "dig", skills: ["digging"], yield: 1 }] }),
    }),
    item("pebble", "Moon pebble", "material", {
      keywords: ["ore"],
      source: source({
        skills: ["digging", "diving"],
        activities: [
          { activity: "dig", skills: ["digging"], yield: 2 },
          { activity: "dive", skills: ["diving"], yield: 1 },
        ],
      }),
    }),
    // The name must be shown as text.
    item("lamp", "Lamp <img src=x onerror=alert(1)>", "crafted", {
      gearType: "tool",
      source: source({ skills: ["glasswork"], recipeSkills: ["glasswork"] }),
    }),
    item("soup", "Hot soup", "consumable", {
      source: source({ skills: ["cooking"], recipeSkills: ["cooking"] }),
    }),
  ],
});
