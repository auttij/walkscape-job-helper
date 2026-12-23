// The tables of items, and the details of an open item.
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

const amountCell = (item: ItemView, offers: OfferView[], name: string, comparison: Comparison | null) => {
  const label = { "data-l": name };
  if (!offers.length) return h("td", { ...label, class: "x" });

  const versions = byVersion(offers);
  const statuses = comparison ? versions.map((group) => statusIndex(comparison, item.exportId, group)) : [];
  const amounts = versions.map((group, index) => {
    const status = statuses[index];
    const plain = group[0]!.quality === null && !group[0]!.fine;
    return h(
      "div",
      { class: status === undefined ? "a" : `a k${status}` },
      // The name is not needed if normal is the only version.
      plain && versions.length === 1 ? null : h("span", {}, qualityLabel(group[0]!)),
      h(
        "b",
        {},
        formatAmounts(group.map(({ amount }) => amount)),
        comparison && " ",
        comparison && statusMark(status!, comparison.plenty),
      ),
    );
  });
  // The colour fills the cell if all versions have the same status.
  const same = new Set(statuses).size === 1;
  return h("td", { ...label, class: same && `k${statuses[0]}` }, ...amounts);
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
  const { owned } = comparison;
  const times = timesPossible(owned, item.exportId, offer);
  const missing = offer.amount - (owned.get(versionId(item.exportId, offer)) ?? 0);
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
    chances && "Chance",
    "Amount",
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
      chances && h("td", {}, `${Math.round(offer.chance * 100)} %`),
      h("td", {}, h("b", {}, String(offer.amount))),
      crafted &&
        h(
          "td",
          {},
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

/** `part` makes the row ids unique: an item can be in more than one table. */
export const itemTable = (rows: ItemRow[], part: string, options: TableOptions): HTMLElement => {
  const { columns, compact, comparison, open } = options;
  const body = rows.flatMap((row) => {
    const id = `${part}/${row.item.id}`;
    const cells = columns.map(({ name, difficulties }) =>
      amountCell(
        row.item,
        row.offers.filter((offer) => difficulties.includes(offer.column)),
        name,
        comparison,
      ),
    );
    const line = h("tr", { class: "r" }, h("td", {}, itemButton(row, id, options)), ...cells);
    if (!open.has(id)) return [line];
    return [
      line,
      h("tr", { class: "det" }, h("td", { colspan: columns.length + 1 }, ...details(row, comparison))),
    ];
  });
  const headings = ["Item", ...columns.map(({ name }) => name)];
  return h(
    "table",
    { class: compact ? "main compact" : "main" },
    h("thead", {}, h("tr", {}, ...headings.map((heading) => h("th", {}, heading)))),
    h("tbody", {}, ...body),
  );
};
