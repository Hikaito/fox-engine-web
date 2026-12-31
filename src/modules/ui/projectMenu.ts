import type { Folder, Node } from "../document/nodes";
import { makeButton } from "./shortcuts";

// generate the visualisation of a project structure of a loaded project
export function renderProjectMenu(container: HTMLElement, root: Folder, add: (nodes: Node[]) => void) {

  const list = (nodes: Node[]): HTMLUListElement => {
    const ul = document.createElement("ul");
    for (const node of nodes) {
      const li = document.createElement("li");
      if (node.type === "layer") li.append(makeButton(node.name, () => add([node])));
      else {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = node.name;
        details.append(summary, makeButton("Add whole folder", () => add([node])), list(node.children));
        li.append(details);
      }
      ul.append(li);
    }
    return ul;
  };
  container.replaceChildren(makeButton("Add everything", () => add(root.children)), list(root.children));
}
