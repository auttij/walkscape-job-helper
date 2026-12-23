import { craftedQualityName, fineName } from "../core/index.js";
import type { Offer, OwnedVersion } from "../core/index.js";
import type { JobCheck } from "../data/pageData.js";
import type { WeekView } from "./model.js";

/** 1234567 as "1 234 567", with spaces that do not break. */
export const formatNumber = (value: number): string => value.toLocaleString("en-GB").replace(/,/g, "\u00a0");

/** Different amounts: "43", "43 or 108", and "3 to 10" for three or more. */
export const formatAmounts = (amounts: number[]): string => {
  const sorted = [...new Set(amounts)].sort((a, b) => a - b);
  return sorted.length > 2 ? `${sorted[0]} to ${sorted.at(-1)}` : sorted.join(" or ");
};

/** Name of the version that a job asks for. */
export const versionName = ({ quality, fine }: Pick<Offer, "quality" | "fine">): string =>
  quality === null ? fineName(fine) : craftedQualityName(quality);

/** For example "You have 12 normal, 3 good". */
export const formatOwned = (versions: OwnedVersion[]): string => {
  const parts = versions.map((version) => {
    const plain = version.quality === null && !version.fine;
    return formatNumber(version.amount) + (plain ? "" : ` ${versionName(version).toLowerCase()}`);
  });
  return `You have ${parts.join(", ") || "none"}`;
};

/** The note about the check against live jobs. Null if the check was not done. */
export const jobCheckText = (check: JobCheck | null): string => {
  if (!check) return "The amounts were not checked against live jobs.";
  const { matches, mismatches } = check;
  const total = matches + mismatches;
  const date = check.checkedAt.slice(0, 10);
  return mismatches
    ? `${mismatches} of ${total} live jobs had other amounts or qualities on ${date}. The amounts on this page can be out of date.`
    : `Checked on ${date}: the amounts match all ${total} live jobs of that week.`;
};

/** The note next to the tabs. */
export const weekText = (week: Pick<WeekView, "endsAt"> | null, current: boolean): string => {
  if (!week) return "This page was made without the jobs of a week.";
  const end = `${week.endsAt.slice(0, 16).replace("T", " ")} UTC`;
  return current ? `This week ends on ${end}.` : `The week of this page ended on ${end}. Its jobs are not shown.`;
};
