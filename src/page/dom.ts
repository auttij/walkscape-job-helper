type Attributes = Record<string, string | number | boolean>;
export type Child = Node | string | false | null;

/**
 * Makes an element. Strings become text, never HTML, so names from the game
 * data and from the export are safe. `true` sets an empty attribute, and
 * `false` leaves it out.
 */
export const h = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Attributes = {},
  ...children: Child[]
): HTMLElementTagNameMap[Tag] => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== false) element.setAttribute(name, value === true ? "" : String(value));
  }
  element.append(...children.filter((child) => child !== false && child !== null));
  return element;
};

/** An element of index.html. */
export const byId = <Type extends HTMLElement>(id: string, type: new () => Type): Type => {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`The page has no #${id}`);
  return element;
};
