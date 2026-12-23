import { expect, it } from "vitest";
import type { PageData } from "./pageData.js";
import { renderPage } from "./renderPage.js";

const data = (version: string): PageData => ({
  version,
  builtAt: "2000-01-02T03:04:05.000Z",
  skills: {},
  factions: [],
  boards: [],
  activities: {},
  chests: {},
  items: [],
  jobCheck: null,
  week: null,
});

it("puts the data in the page, with no text that can close the script", () => {
  const nasty = data("</script><!-- $& $1 -->");
  const page = renderPage("<script>__PAGE_DATA__</script>", nasty);
  const json = page.slice("<script>".length, -"</script>".length);
  expect(json).not.toContain("<");
  expect(JSON.parse(json)).toEqual(nasty);
});

it("stops if the page does not have one place for the data", () => {
  expect(() => renderPage("<p></p>", data("v"))).toThrow("one place");
  expect(() => renderPage("__PAGE_DATA__ __PAGE_DATA__", data("v"))).toThrow("one place");
});
