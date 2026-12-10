// A tiny element builder. It sticks to createElement, append, setAttribute and textContent so the
// same code runs in a browser and under the tests' DOM stand-in.

/**
 * Build an element.
 *
 * :param tag: The tag name.
 * :param attrs: Attributes. `class` sets className; `text` sets textContent; keys starting with
 *   "on" add listeners; true means a bare attribute; false, null and undefined are skipped.
 * :param children: Strings or nodes. Falsy children are skipped.
 */
export function h(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === false || value === null || value === undefined) {
      continue;
    }
    if (key === "class") {
      element.className = value;
    } else if (key === "text") {
      element.textContent = value;
    } else if (key.startsWith("on") && typeof value === "function") {
      element.addEventListener(key.slice(2), value);
    } else if (value === true) {
      element.setAttribute(key, "");
    } else {
      element.setAttribute(key, String(value));
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    // append() takes strings as text in browsers, and the test stand-in keeps them as they are.
    element.append(child);
  }
  return element;
}
