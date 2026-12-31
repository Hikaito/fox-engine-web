import type { Folder, Node } from "../document/nodes";
import { History, setProp } from "../services/history";
import { makeElement as mkEl } from "./shortcuts";
import { layerTools } from "./layerTools";

export function renderLayerView(
  container: HTMLElement,
  root: Folder,
  history: History,
  selected: Node | null,
  select: (node: Node) => void,
){
  let found: { node: Node; parent: Folder } | null = null;
  const folders: { folder: Folder; label: string }[] = [{ folder: root, label: "Top level" }];

  //#region layer list
  // Walks every node, including collapsed ones, to find the selection and all folders.
  const list = (parent: Folder, path: string, inSelection: boolean): HTMLUListElement => {
    const ul = mkEl("ul");
    for (const node of parent.children) {
      if (node === selected) found = { node, parent };
      const li = mkEl("li");
      const eye = mkEl("input", { type: "checkbox", checked: node.visible, ariaLabel: `Show ${node.name}` });
      eye.onchange = () => history.run(setProp(node, "visible", eye.checked));
      const name = mkEl("button", {
        textContent: `${node.clip ? "↳ " : ""}${node.type === "folder" ? "📁 " : ""}${node.name}`,
        className: node === selected ? "selected" : "",
      });
      name.onclick = () => select(node);
      li.append(eye, name);
      if (node.type === "folder") {
        const toggle = mkEl("button", { textContent: node.expanded ? "▾" : "▸", ariaLabel: "Expand or collapse" });
        toggle.onclick = () => { node.expanded = !node.expanded; select(node); };
        li.append(toggle);
        // A folder can't be moved into itself or its own subfolders.
        const blocked = inSelection || node === selected;
        if (!blocked) folders.push({ folder: node, label: path + node.name });
        const children = list(node, `${path}${node.name} / `, blocked);
        if (node.expanded) li.append(children);
      }
      ul.append(li);
    }
    return ul;
  };
  //#endregion

  //#region generate sidebar
  const tree = list(root, "", false);
  const tools = layerTools(history, root, folders, select, found);
  container.replaceChildren(tools, tree);
  //#endregion
}
