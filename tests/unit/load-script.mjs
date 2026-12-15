// Evaluate one of the SVG's classic scripts and return the named globals.
import { readFileSync } from "node:fs";

export function loadScript(path, names) {
  const src = readFileSync(new URL("../../" + path, import.meta.url), "utf8");
  return new Function(`${src}\nreturn { ${names.join(", ")} };`)();
}
