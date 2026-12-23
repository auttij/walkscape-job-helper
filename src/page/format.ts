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

/** A warning if the real jobs differ from the calculated amounts. Null if there is nothing to say. */
export const jobCheckText = (check: JobCheck | null): string | null =>
  check?.mismatches
    ? "Some real jobs of this week ask for other amounts than expected. The amounts in \"All possible jobs\" can be out of date."
    : null;

const twoDigits = (value: number): string => String(value).padStart(2, "0");

/** In the time zone of the player, for example "2026-12-28 at 02:00". */
const localTime = (iso: string): string => {
  const date = new Date(iso);
  const day = [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join("-");
  return `${day} at ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
};

/** The note next to the tabs. */
export const weekText = (week: Pick<WeekView, "endsAt"> | null, current: boolean): string => {
  if (!week) return "This week's jobs are not available right now.";
  return current ? `New jobs on ${localTime(week.endsAt)}` : "The jobs of the new week are not here yet.";
};
