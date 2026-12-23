// The table of factions, boards and difficulties.
import { DIFFICULTY_NAMES } from "../core/index.js";
import { h } from "./dom.js";
import {
  isJobShown,
  isJobUnlocked,
  isJobWanted,
  levelOf,
  reputationOf,
  toggleJobs,
} from "./model.js";
import type { BoardView, FactionView, JobView, PageModel, Selection } from "./model.js";

export interface JobsPanel {
  rows: HTMLElement[];
  /** Shows the current selection. */
  update: () => void;
  summary: () => string;
}

/** Changes `selection` in place, then calls `onChange`. */
export const makeJobsPanel = (model: PageModel, selection: Selection, onChange: () => void): JobsPanel => {
  const updates: (() => void)[] = [];

  const jobButton = (board: BoardView, job: JobView) => {
    const name = DIFFICULTY_NAMES[job.column]!;
    const button = h("button", { type: "button", "aria-label": `${board.name}, ${name}` });
    button.addEventListener("click", () => {
      toggleJobs(selection, [job]);
      onChange();
    });
    updates.push(() => {
      const unlocked = isJobUnlocked(selection, job);
      const wanted = isJobWanted(selection, job);
      button.disabled = !unlocked || selection.offBoards.has(board.id);
      button.setAttribute("aria-pressed", String(wanted));
      button.textContent = !unlocked ? `Level ${job.requiredLevel}` : wanted ? "✓" : "Off";
    });
    return button;
  };

  const boardRow = (board: BoardView) => {
    const checkbox = h("input", { type: "checkbox" });
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selection.offBoards.delete(board.id);
      else selection.offBoards.add(board.id);
      onChange();
    });
    const cells = DIFFICULTY_NAMES.map((_, column) => {
      const job = board.jobs.find((each) => each.column === column);
      return job ? jobButton(board, job) : h("span");
    });
    const row = h("div", { class: "br" }, h("label", {}, checkbox, board.name), ...cells);
    updates.push(() => {
      checkbox.checked = !selection.offBoards.has(board.id);
      row.classList.toggle("dim", !checkbox.checked);
    });
    return row;
  };

  const factionRow = (faction: FactionView) => {
    const reputation = h("input", {
      class: "rp",
      type: "number",
      min: 0,
      step: "any",
      "aria-label": `${faction.name} reputation`,
    });
    const level = h(
      "select",
      { "aria-label": `${faction.name} level` },
      ...[0, ...faction.breakpoints].map((_, index) => h("option", { value: index }, `Level ${index}`)),
    );
    const set = (value: number) => {
      selection.reputation.set(faction.exportId, value);
      onChange();
    };
    const showReputation = () => {
      reputation.value = String(reputationOf(selection, faction));
    };
    reputation.addEventListener("input", () => set(Math.max(0, Number(reputation.value) || 0)));
    reputation.addEventListener("blur", showReputation);
    level.addEventListener("change", () => {
      const index = Number(level.value);
      set(index ? faction.breakpoints[index - 1]! : 0);
      showReputation();
    });
    updates.push(() => {
      // Do not change the text while the player types in it.
      if (document.activeElement !== reputation) showReputation();
      level.value = String(levelOf(selection, faction));
    });
    return h(
      "div",
      { class: "f" },
      h("div", { class: "fi" }, h("img", { src: faction.icon, alt: "" }), h("strong", {}, faction.name), reputation, level),
      h("div", {}, ...faction.boards.map(boardRow)),
    );
  };

  const columnButton = (name: string, column: number) => {
    const button = h("button", { type: "button" }, name);
    button.addEventListener("click", () => {
      const jobs = model.jobs.filter(
        (job) => job.column === column && isJobUnlocked(selection, job) && !selection.offBoards.has(job.board),
      );
      toggleJobs(selection, jobs);
      onChange();
    });
    return button;
  };

  const heading = h(
    "div",
    { class: "f hd" },
    h("div", { class: "fi" }, h("span"), h("span", {}, "Faction"), h("span", {}, "Reputation"), h("span", {}, "Level")),
    h("div", { class: "br" }, h("span"), ...DIFFICULTY_NAMES.map(columnButton)),
  );

  return {
    rows: [heading, ...model.factions.map(factionRow)],
    update: () => updates.forEach((update) => update()),
    summary: () => {
      const unlocked = model.jobs.filter((job) => isJobUnlocked(selection, job));
      const shown = unlocked.filter((job) => isJobShown(selection, job));
      return `Boards and difficulties: ${shown.length} of ${unlocked.length} unlocked shown`;
    },
  };
};
