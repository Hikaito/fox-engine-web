import type { Folder, Node } from "../document/nodes";

export function renderProjectMenu(container: HTMLElement, root: Folder, add: (nodes: Node[]) => void) {
  const button = (text: string, nodes: Node[]) => {
    const b = document.createElement("button");
    b.textContent = text;
    b.onclick = () => add(nodes);
    return b;
  };
  const list = (nodes: Node[]): HTMLUListElement => {
    const ul = document.createElement("ul");
    for (const node of nodes) {
      const li = document.createElement("li");
      if (node.type === "layer") li.append(button(node.name, [node]));
      else {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = node.name;
        details.append(summary, button("Add whole folder", [node]), list(node.children));
        li.append(details);
      }
      ul.append(li);
    }
    return ul;
  };
  container.replaceChildren(button("Add everything", root.children), list(root.children));
}
