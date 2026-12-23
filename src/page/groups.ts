import type { PageItem } from "../data/pageData.js";
import type { ItemView, PageModel } from "./model.js";

/** Headings and their item types, in page order. */
export const TYPE_GROUPS = [
  {
    name: "Materials",
    types: [
      "Ores and nuggets",
      "Bars",
      "Rough gems",
      "Cut gems",
      "Logs",
      "Planks",
      "Raw fish",
      "Hides and meat",
      "Plants and ingredients",
      "Other materials",
    ],
  },
  { name: "Consumables", types: ["Cooked fish", "Food", "Drinks"] },
  {
    name: "Crafted gear",
    types: ["Tools and lights", "Weapons and shields", "Clothing and armour", "Jewellery"],
  },
] as const;

export type ItemType = (typeof TYPE_GROUPS)[number]["types"][number];

/** The first match counts: raw fish can also be an ingredient. */
const MATERIAL_KEYWORDS: [string, ItemType][] = [
  ["ore", "Ores and nuggets"],
  ["nugget", "Ores and nuggets"],
  ["bar", "Bars"],
  ["rough_gem", "Rough gems"],
  ["cut_gem", "Cut gems"],
  ["log", "Logs"],
  ["plank", "Planks"],
  ["fish", "Raw fish"],
  ["hunting_product", "Hides and meat"],
  ["hide", "Hides and meat"],
  ["plant", "Plants and ingredients"],
  ["ingredient", "Plants and ingredients"],
];

const GEAR_TYPES: Record<string, ItemType> = {
  tool: "Tools and lights",
  primary: "Weapons and shields",
  secondary: "Weapons and shields",
  ring: "Jewellery",
  neck: "Jewellery",
};

type TypedItem = Pick<PageItem, "type" | "gearType" | "keywords">;

/** Null for loot gear, which is listed by chest and activity. */
export const itemType = ({ type, gearType, keywords }: TypedItem): ItemType | null => {
  if (type === "loot") return null;
  if (type === "consumable") {
    if (keywords.includes("beverage")) return "Drinks";
    return keywords.includes("cooked_fish") ? "Cooked fish" : "Food";
  }
  if (type === "material") {
    return MATERIAL_KEYWORDS.find(([keyword]) => keywords.includes(keyword))?.[1] ?? "Other materials";
  }
  return GEAR_TYPES[gearType ?? ""] ?? "Clothing and armour";
};

export type GroupBy = "type" | "skill";

export interface Group<Row> {
  name: string;
  /** True if the group has one link in the navigation, not one for each part. */
  oneLink: boolean;
  parts: { name: string; rows: Row[] }[];
}

/** Rows by heading. An item can be in more than one group. Empty groups are left out. */
export const groupRows = <Row extends { item: ItemView }>(
  { skills }: Pick<PageModel, "skills">,
  rows: Row[],
  by: GroupBy,
): Group<Row>[] => {
  const ofTypes = (types: readonly ItemType[], from: Row[]) =>
    types.map((type) => ({ name: type, rows: from.filter(({ item }) => item.type === type) }));
  const lootBy = (names: (item: ItemView) => string[]) => {
    const loot = rows.filter(({ item }) => item.type === null);
    const all = [...new Set(loot.flatMap(({ item }) => names(item)))].sort((a, b) => a.localeCompare(b));
    return all.map((name) => ({ name, rows: loot.filter(({ item }) => names(item).includes(name)) }));
  };

  const groups: Group<Row>[] = [
    ...(by === "type"
      ? TYPE_GROUPS.map(({ name, types }) => ({ name, oneLink: false, parts: ofTypes(types, rows) }))
      : skills.map((skill) => ({
        name: skill,
        oneLink: true,
        parts: ofTypes(
          TYPE_GROUPS.flatMap(({ types }) => [...types]),
          rows.filter(({ item }) => item.skills.includes(skill)),
        ),
      }))),
    { name: "Loot gear from chests", oneLink: true, parts: lootBy((item) => item.chests) },
    {
      name: "Loot gear from activities",
      oneLink: true,
      parts: lootBy((item) => item.activities.map(({ name }) => name)),
    },
  ];
  return groups
    .map((group) => ({ ...group, parts: group.parts.filter((part) => part.rows.length) }))
    .filter((group) => group.parts.length);
};
