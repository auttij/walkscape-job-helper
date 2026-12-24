import { DIFFICULTY_NAMES, filterFine, itemVersionIds, readExport, spareItems } from "../core/index.js";
import type { FineFilter } from "../core/index.js";
import type { PageData } from "../data/pageData.js";
import { byId, h } from "./dom.js";
import { jobCheckText, weekText } from "./format.js";
import { groupRows } from "./groups.js";
import { itemList, statusMark } from "./itemTable.js";
import type { AmountColumn, ItemRow } from "./itemTable.js";
import { makeJobsPanel } from "./jobsPanel.js";
import { isGear, isJobShown, isWeekCurrent, makeModel } from "./model.js";
import * as saved from "./saved.js";
import { STATUSES, statusIndex, statusTexts } from "./status.js";
import type { Comparison } from "./status.js";

/** Reading `localStorage` can throw, for example if cookies are blocked. */
const getStore = (): saved.Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const model = makeModel(JSON.parse(byId("data", HTMLElement).textContent) as PageData);
const gearIds = model.items.filter(isGear).map(({ exportId }) => exportId);
const store = getStore();
const filters = saved.loadFilters(store);
const selection = saved.loadSelection(store);
let owned = saved.loadOwned(store);
const open = new Set<string>();

const search = byId("search", HTMLInputElement);
const groupBy = byId("group-by", HTMLSelectElement);
const fine = byId("fine", HTMLSelectElement);
const layout = byId("layout", HTMLSelectElement);
const status = byId("status", HTMLSelectElement);
const plenty = byId("plenty", HTMLInputElement);
const jobs = byId("jobs", HTMLDetailsElement);
const exportPanel = byId("exp", HTMLDetailsElement);
const exportText = byId("export-text", HTMLTextAreaElement);
const message = byId("msg", HTMLElement);
const results = byId("out", HTMLElement);
const jobSets = [...byId("job-set", HTMLElement).querySelectorAll("input")];
/** The width where style.css changes to the layout of a narrow screen. */
const narrow = window.matchMedia("(max-width: 880px)");

const jobsPanel = makeJobsPanel(model, selection, () => {
  saved.saveSelection(store, selection);
  draw();
});

/** The status of each row, for the filter and its counts. */
const filterByStatus = (rows: ItemRow[], comparison: Comparison): ItemRow[] => {
  const statuses = new Map(rows.map((row) => [row, statusIndex(comparison, row.item.exportId, row.offers)]));
  const count = (from: number, to = from) =>
    [...statuses.values()].filter((index) => index >= from && index <= to).length;

  const texts = statusTexts(comparison.plenty);
  const bestFirst = STATUSES.map((_, index) => index).reverse();
  status.replaceChildren(
    h("option", { value: "" }, "Show all"),
    ...bestFirst.map((index) => h("option", { value: index }, `${texts[index]!.name} (${count(index)})`)),
    h("option", { value: "e" }, `Every job at least once (${count(2, 3)})`),
  );
  status.value = filters.status;
  byId("key", HTMLElement).replaceChildren(
    ...bestFirst.map((index) =>
      h("span", {}, statusMark(index, comparison.plenty), ` ${texts[index]!.name}: ${texts[index]!.meaning}`),
    ),
  );

  if (!filters.status) return rows;
  return rows.filter((row) => {
    const index = statuses.get(row)!;
    return filters.status === "e" ? index >= 2 : index === Number(filters.status);
  });
};

const amountColumns = (difficulties: number[], compact: boolean): AmountColumn[] =>
  compact
    ? [{ name: "All difficulties", difficulties }]
    : difficulties.map((difficulty) => ({ name: DIFFICULTY_NAMES[difficulty]!, difficulties: [difficulty] }));

const drawResults = (rows: ItemRow[], difficulties: number[], comparison: Comparison | null) => {
  const compact = layout.value === "compact";
  const options = { columns: amountColumns(difficulties, compact), compact, comparison, open };
  const links: HTMLElement[] = [];
  const link = (id: string, name: string, count: number) =>
    links.push(h("a", { href: `#${id}` }, `${name} `, h("b", {}, String(count))));

  const sections = groupRows(model, rows, filters.groupBy).map((group, groupIndex) => {
    const id = `group-${groupIndex}`;
    if (group.oneLink) link(id, group.name, new Set(group.parts.flatMap((part) => part.rows)).size);
    const parts = group.parts.flatMap((part, partIndex) => {
      const partId = `${id}-${partIndex}`;
      if (!group.oneLink) link(partId, part.name, part.rows.length);
      return [
        h("h3", { id: partId }, `${part.name} `, h("span", {}, String(part.rows.length))),
        itemList(part.rows, `${group.name}/${part.name}`, options),
      ];
    });
    return h("section", { id }, h("h2", {}, group.name), ...parts);
  });
  byId("nav", HTMLElement).replaceChildren(...links);
  results.replaceChildren(...sections);
};

/** Shows the tabs, and gives the items of the one that is open. */
const drawJobSet = () => {
  const { week } = model;
  const current = isWeekCurrent(week, new Date());
  const shown = current ? filters.jobSet : "all";
  for (const input of jobSets) {
    input.checked = input.value === shown;
    input.disabled = input.value === "week" && !current;
  }
  byId("week", HTMLElement).textContent = weekText(week, current);
  return current && shown === "week" ? week.items : model.items;
};

function draw(): void {
  const comparison = owned && { owned, spare: spareItems(owned, gearIds), plenty: filters.plenty };
  layout.value = filters.layout ?? (narrow.matches ? "compact" : "split");
  const items = drawJobSet();
  jobsPanel.update();
  byId("jobs-title", HTMLElement).textContent = jobsPanel.summary();
  byId("export-title", HTMLElement).textContent = owned
    ? "Compared with my items. Change or remove"
    : "Compare with my items";
  results.className = owned ? "own" : "";
  document.querySelectorAll<HTMLElement>(".mine").forEach((element) => {
    element.hidden = !owned;
  });

  const shownJobs = model.jobs.filter((job) => isJobShown(selection, job));
  const shownKeys = new Set(shownJobs.map(({ key }) => key));
  const difficulties = [...new Set(shownJobs.map(({ column }) => column))].sort((a, b) => a - b);
  const searched = filters.search.trim().toLowerCase();
  const matches = items
    .filter(({ name }) => name.toLowerCase().includes(searched))
    .map((item): ItemRow => {
      const offers = item.offers.filter(({ jobKey }) => shownKeys.has(jobKey));
      return { item, offers: filterFine(offers, filters.fine) };
    })
    .filter(({ offers }) => offers.length);
  const rows = comparison ? filterByStatus(matches, comparison) : matches;

  drawResults(rows, difficulties, comparison);
  byId("count", HTMLElement).textContent = rows.length
    ? `${rows.length} of ${items.length} items`
    : difficulties.length
      ? "No items match. Clear the search or a filter."
      : "No jobs are selected. Turn on a board and a difficulty.";
}

const setUpFilters = () => {
  search.value = filters.search;
  groupBy.value = filters.groupBy;
  fine.value = filters.fine;
  plenty.value = String(filters.plenty);
  const onInput = (element: HTMLElement, change: () => void) =>
    element.addEventListener("input", () => {
      change();
      saved.saveFilters(store, filters);
      draw();
    });
  onInput(search, () => (filters.search = search.value));
  onInput(groupBy, () => (filters.groupBy = groupBy.value === "skill" ? "skill" : "type"));
  onInput(fine, () => (filters.fine = fine.value as FineFilter));
  onInput(layout, () => (filters.layout = layout.value === "compact" ? "compact" : "split"));
  jobSets.forEach((input) => onInput(input, () => (filters.jobSet = input.value === "week" ? "week" : "all")));
  narrow.addEventListener("change", draw);
  onInput(status, () => (filters.status = status.value as saved.StatusFilter));
  onInput(plenty, () => (filters.plenty = saved.readPlenty(plenty.value)));
};

const setUpJobs = () => {
  byId("jobs-table", HTMLElement).replaceChildren(...jobsPanel.rows);
  jobs.open = saved.loadJobsOpen(store);
  jobs.addEventListener("toggle", () => saved.saveJobsOpen(store, jobs.open));
  const setBoards = (change: () => void) => {
    change();
    saved.saveSelection(store, selection);
    draw();
  };
  byId("all", HTMLElement).addEventListener("click", () =>
    setBoards(() => {
      selection.offBoards.clear();
      selection.offJobs.clear();
    }),
  );
  byId("none", HTMLElement).addEventListener("click", () =>
    setBoards(() => model.jobs.forEach(({ board }) => selection.offBoards.add(board))),
  );
};

const loadExport = () => {
  let json: unknown;
  try {
    json = JSON.parse(exportText.value);
  } catch {
    message.textContent = "This is not a complete export. Copy the full text from the game and paste it again.";
    return;
  }
  const player = readExport(json);
  if (!player) {
    message.textContent = "This export has no bank or inventory.";
    return;
  }

  // Only the items of this page are kept.
  const versionIds = new Set(model.items.flatMap((item) => itemVersionIds(item.exportId)));
  owned = new Map([...player.owned].filter(([id]) => versionIds.has(id)));
  if (player.reputation) {
    for (const { exportId } of model.factions) {
      selection.reputation.set(exportId, player.reputation.get(exportId) ?? 0);
    }
  }
  const kept = saved.saveOwned(store, owned);
  saved.saveSelection(store, selection);

  const count = model.items.filter((item) => itemVersionIds(item.exportId).some((id) => owned?.has(id))).length;
  message.textContent =
    `Loaded. You have ${count} of the ${model.items.length} items.` +
    (kept ? "" : " This browser cannot save them for your next visit.");
  exportText.value = "";
  exportPanel.open = false;
  draw();
};

const removeExport = () => {
  owned = null;
  selection.reputation.clear();
  filters.status = "";
  saved.removeOwned(store);
  saved.saveSelection(store, selection);
  saved.saveFilters(store, filters);
  message.textContent = "Your items and reputation are removed.";
  draw();
};

const setUpExport = () => {
  byId("load", HTMLElement).addEventListener("click", loadExport);
  // The text is in the field only after the event.
  exportText.addEventListener("paste", () => setTimeout(loadExport));
  byId("clear", HTMLElement).addEventListener("click", removeExport);
};

const setUpResults = () => {
  results.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>(".it") : null;
    const id = button?.dataset.id;
    if (id === undefined) return;
    if (!open.delete(id)) open.add(id);
    draw();
    // The button is a new element after drawing, so it needs the focus again.
    [...results.querySelectorAll<HTMLElement>(".it")]
      .find((element) => element.dataset.id === id)
      ?.focus({ preventScroll: true });
  });
};

/** The button shows when the tabs are above the screen, and scrolls back to them. */
const setUpToTop = () => {
  const button = byId("to-top", HTMLButtonElement);
  const tabs = byId("job-set", HTMLElement);
  // The margin counts all that is below the screen as visible. Without it, a
  // jump from above the tabs to below them would not be a change.
  const below = { rootMargin: "0px 0px 1000000px 0px" };
  new IntersectionObserver(([entry]) => (button.hidden = entry?.isIntersecting ?? true), below).observe(tabs);
  button.addEventListener("click", () => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The button disappears, so the keyboard focus goes to the open tab.
    jobSets.find((input) => input.checked)?.focus({ preventScroll: true });
    tabs.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  });
};

const showFacts = () => {
  byId("version", HTMLElement).textContent =
    `Updated on ${model.builtAt.slice(0, 10)}. Game data version ${model.version}.`;
  const jobCheck = byId("job-check", HTMLElement);
  const warning = jobCheckText(model.jobCheck);
  jobCheck.textContent = warning;
  jobCheck.hidden = warning === null;
};

setUpFilters();
setUpJobs();
setUpExport();
setUpResults();
setUpToTop();
showFacts();
draw();
