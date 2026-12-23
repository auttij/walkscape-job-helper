import type { PageData } from "./pageData.js";

const DATA_PLACEHOLDER = "__PAGE_DATA__";

/**
 * Puts the data in the page.
 * @param shell the page without data, `dist/page/shell.html`
 */
export const renderPage = (shell: string, data: PageData): string => {
  const [before, after, ...rest] = shell.split(DATA_PLACEHOLDER);
  if (before === undefined || after === undefined || rest.length) {
    throw new Error("The page must have one place for the data");
  }
  // Without `<`, no text in the data can close the script element.
  return before + JSON.stringify(data).replace(/</g, "\\u003c") + after;
};
