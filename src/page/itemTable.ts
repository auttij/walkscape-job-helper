// The lists of items, and the details of an open item.
import {
  craftedQualityName,
  DIFFICULTY_NAMES,
  lootQualityName,
  ownedVersions,
  QUALITIES,
  timesPossible,
  versionId,
} from "../core/index.js";
import { h } from "./dom.js";
import type { Child } from "./dom.js";
import { formatAmounts, formatNumber, formatOwned, versionName } from "./format.js";
import type { ItemView, OfferView } from "./model.js";
import { statusIndex, statusTexts } from "./status.js";
import type { Comparison } from "./status.js";

/** An item with the offers that are switched on. There is at least one. */
export interface ItemRow {
  item: ItemView;
  offers: OfferView[];
}

/** A column of amounts. */
export interface AmountColumn {
  name: string;
  /** Indexes in `DIFFICULTY_NAMES`. */
  difficulties: number[];
}

export interface TableOptions {
  columns: AmountColumn[];
  compact: boolean;
  /** Null if the player has not loaded an export. */
  comparison: Comparison | null;
  /** Row ids of the open items. */
  open: ReadonlySet<string>;
}

export const statusMark = (index: number, plenty: number): HTMLElement => {
  const { mark, name, meaning } = statusTexts(plenty)[index]!;
  return h("span", { class: `m k${index}`, title: `${name}: ${meaning}`, role: "img", "aria-label": name }, mark);
};

const qualityLabel = (offer: OfferView): Child => {
  const name = versionName(offer);
  if (offer.fine) return h("span", { class: "q fine" }, name);
  return offer.quality === null ? name : h("span", { class: `q ${offer.quality}` }, name);
};

/** Offers of the same version together: normal, then by quality, then fine. */
const byVersion = (offers: OfferView[]): OfferView[][] => {
  const order = ({ quality, fine }: OfferView) =>
    fine ? QUALITIES.length : quality === null ? -1 : QUALITIES.indexOf(quality);
  const versions = new Map<number, OfferView[]>();
  for (const offer of offers) {
    const key = order(offer);
    versions.set(key, [...(versions.get(key) ?? []), offer]);
  }
  return [...versions].sort(([a], [b]) => a - b).map(([, group]) => group);
};

/** The amounts of an item: a row for each version, a column for each difficulty that asks for it. */
const amountTable = ({ item, offers }: ItemRow, { columns, compact, comparison }: TableOptions): HTMLElement => {
  const versions = byVersion(offers);
  const used = columns.filter(({ difficulties }) => offers.some(({ column }) => difficulties.includes(column)));
  // The name is not needed if normal is the only version.
  const named = versions.length > 1 || versions.some(([offer]) => offer!.quality !== null || offer!.fine);

  const cell = (version: OfferView[], { name, difficulties }: AmountColumn) => {
    const asked = version.filter(({ column }) => difficulties.includes(column));
    if (!asked.length) return h("td", { "data-l": name });
    const amounts = formatAmounts(asked.map(({ amount }) => amount));
    if (!comparison) return h("td", { "data-l": name }, amounts);
    const status = statusIndex(comparison, item.exportId, asked);
    return h("td", { "data-l": name, class: `k${status}` }, `${amounts} `, statusMark(status, comparison.plenty));
  };
  const rows = versions.map((version) =>
    h(
      "tr",
      {},
      named && h("th", { scope: "row" }, qualityLabel(version[0]!)),
      ...used.map((column) => cell(version, column)),
    ),
  );
  const head = h(
    "thead",
    {},
    h("tr", {}, named && h("td"), ...used.map(({ name }) => h("th", { scope: "col" }, name))),
  );
  return h("table", { class: "amounts" }, !compact && head, h("tbody", {}, ...rows));
};

const sourceLines = (item: ItemView): HTMLElement[] => {
  const activities = item.activities.map(({ name, skills }) => (skills.length ? `${name} (${skills.join(", ")})` : name));
  return [
    { label: "Made with", names: item.recipeSkills },
    { label: "Activities", names: activities },
    { label: "Chests", names: item.chests },
  ]
    .filter(({ names }) => names.length)
    .map(({ label, names }) => h("p", { class: "from" }, h("b", {}, `${label}:`), ` ${names.join(", ")}`));
};

const possibleCell = (item: ItemView, offer: OfferView, comparison: Comparison): HTMLElement => {
  const { spare } = comparison;
  const times = timesPossible(spare, item.exportId, offer);
  const missing = offer.amount - (spare.get(versionId(item.exportId, offer)) ?? 0);
  const text = times ? `${formatNumber(times)} ${times === 1 ? "time" : "times"}` : `${formatNumber(missing)} more needed`;
  return h("td", { class: `k${statusIndex(comparison, item.exportId, [offer])}` }, h("span", { class: "st" }, text));
};

const details = ({ item, offers }: ItemRow, comparison: Comparison | null): HTMLElement[] => {
  const crafted = offers.some(({ quality }) => quality !== null);
  const versions = crafted || offers.some(({ fine }) => fine);
  const chances = offers.some(({ chance }) => chance < 1);
  const headings = [
    "Board",
    "Job",
    versions && "Version",
    "Amount",
    chances && "Chance",
    crafted && "Or hand in",
    comparison && "You can do",
  ].filter((heading) => typeof heading === "string");

  const rows = offers.map((offer, index) =>
    h(
      "tr",
      {},
      h("td", {}, offers[index - 1]?.board === offer.board ? "" : offer.boardName),
      h("td", {}, DIFFICULTY_NAMES[offer.column]! + (offer.bonus ? ", bonus" : "")),
      versions && h("td", {}, qualityLabel(offer)),
      h("td", {}, h("b", {}, String(offer.amount))),
      chances && h("td", {}, `${Math.round(offer.chance * 100)} %`),
      crafted &&
        h(
          "td",
          { class: "hand-in" },
          offer.alternatives
            .map(({ quality, amount }) => `${amount} ${craftedQualityName(quality).toLowerCase()}`)
            .join(", "),
        ),
      comparison && possibleCell(item, offer, comparison),
    ),
  );
  const head = h("thead", {}, h("tr", {}, ...headings.map((heading) => h("th", {}, heading))));
  return [
    ...sourceLines(item),
    h("div", { class: "scroll" }, h("table", {}, head, h("tbody", {}, ...rows))),
  ];
};

const itemButton = ({ item, offers }: ItemRow, id: string, { comparison, open }: TableOptions): HTMLElement => {
  const boards = [...new Set(offers.map(({ boardName }) => boardName))].join(", ");
  const loot = item.quality ? `${lootQualityName(item.quality)} loot. ` : "";
  const lines = [h("strong", {}, item.name), h("small", {}, loot + boards)];
  if (comparison) {
    const status = statusIndex(comparison, item.exportId, offers);
    const owned = formatOwned(ownedVersions(comparison.owned, item.exportId, offers));
    const name = statusTexts(comparison.plenty)[status]!.name;
    lines.push(h("small", {}, `${owned}. `, h("span", { class: `st k${status}` }, name)));
  }
  return h(
    "button",
    { class: "it", type: "button", "data-id": id, "aria-expanded": String(open.has(id)) },
    h("img", { src: item.icon, alt: "" }),
    h("span", {}, ...lines),
  );
};

/** The most difficulties of an item for which the tiles can be narrow. */
const NARROW_COLUMNS = 2;

/** `part` makes the row ids unique: an item can be in more than one list. */
export const itemList = (rows: ItemRow[], part: string, options: TableOptions): HTMLElement => {
  const { compact, comparison, open } = options;
  const tiles = rows.flatMap((row) => {
    const id = `${part}/${row.item.id}`;
    const tile = h(
      "li",
      { class: open.has(id) ? "r open" : "r" },
      itemButton(row, id, options),
      amountTable(row, options),
    );
    if (!open.has(id)) return [tile];
    return [tile, h("li", { class: "det" }, h("strong", {}, row.item.name), ...details(row, comparison))];
  });
  const widest = Math.max(...rows.map(({ offers }) => new Set(offers.map(({ column }) => column)).size));
  return h("ul", { class: compact || widest <= NARROW_COLUMNS ? "items narrow" : "items" }, ...tiles);
};
