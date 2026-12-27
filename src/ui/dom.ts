/** Finds an element the page always has. */
export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`The page has no #${id}`);
  }
  return found as T;
}

/** Makes an element with a class and, if given, text or children. */
export function make(
  tag: keyof HTMLElementTagNameMap,
  className: string,
  content: string | readonly Node[] = '',
): HTMLElement {
  const made = document.createElement(tag);
  made.className = className;
  if (typeof content === 'string') {
    made.textContent = content;
  } else {
    made.append(...content);
  }
  return made;
}
