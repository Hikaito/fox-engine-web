import type { Folder, Node } from "../document/nodes";
import { createFolder} from "../document/nodes";
import { History, setProp } from "../action/history";
import { makeButton as mkButton, makeElement as mkEl } from "./shortcuts";

/** Replace `count` items at `index` with `items`, undoably. */
function splice(folder: Folder, index: number, count: number, ...items: Node[]) {
  let removed: Node[] = [];
  return {
    execute: () => { removed = folder.children.splice(index, count, ...items); },
    undo: () => { folder.children.splice(index, items.length, ...removed); },
  };
}

export function renderLayerView(
  container: HTMLElement,
  root: Folder,
  history: History,
  selected: Node | null,
  select: (node: Node) => void,
) {
  let found: { node: Node; parent: Folder } | null = null;
  const folders: { folder: Folder; label: string }[] = [{ folder: root, label: "Top level" }];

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

  const tree = list(root, "", false);
  const tools = mkEl("div", { className: "tools" });
  
  mkButton("Undo", () => history.undo(), tools);
  mkButton("Redo", () => history.redo(), tools);
  mkButton("New folder", () => {
    const name = prompt("Folder name", "New folder")?.trim();
    if (!name) return;
    // Inside a selected folder, beside a selected layer, otherwise at the top level.
    const target = hit?.node.type === "folder" ? hit.node : hit?.parent ?? root;
    const index = hit?.node.type === "layer" ? target.children.indexOf(hit.node) : 0;
    const folder = createFolder(name);
    target.expanded = true;
    history.run(splice(target, index, 0, folder));
    select(folder);
  }, tools);

  const hit = found as { node: Node; parent: Folder } | null;
  if (hit) {
    const { node, parent } = hit;
    const index = parent.children.indexOf(node);
    const move = (to: number) => {
      const swap = () => {
        const c = parent.children;
        [c[index], c[to]] = [c[to], c[index]];
      };
      history.run({ execute: swap, undo: swap });
    };

    // configure movement control
    const moveTo = mkEl("select", { ariaLabel: "Move to folder" });

    mkButton("Move up", () => move(index - 1), tools, index === 0);
    mkButton("Move down", () => move(index + 1), tools, index === parent.children.length - 1);
    moveTo.add(new Option("Move to…", ""));
    folders.forEach((f, i) => { if (f.folder !== parent) moveTo.add(new Option(f.label, String(i))); });
    moveTo.onchange = () => {
      const target = folders[Number(moveTo.value)].folder;
      const out = splice(parent, index, 1);
      const into = splice(target, 0, 0, node);
      target.expanded = true;
      history.run({
        execute: () => { out.execute(); into.execute(); },
        undo: () => { into.undo(); out.undo(); },
      });
    };
    tools.append(moveTo);
        if (node.type === "folder") {
      mkButton("Delete folder and contents", () => history.run(splice(parent, index, 1)), tools);
      mkButton("Delete folder, keep contents", () => history.run(splice(parent, index, 1, ...node.children)), tools);
    } else {
      mkButton("Delete", () => history.run(splice(parent, index, 1)), tools);
    }

    // configure clipping toggle
    mkButton(node.clip ? "Unclip" : "Clip to below", () => history.run(setProp(node, "clip", !node.clip)), tools);

    //#region opacity
    // configure label for opacity
    const opacityLabel = mkEl("label", { textContent: "Opacity " }, tools);
    // opacity slider
    const opacity = mkEl("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(node.alpha) }, opacityLabel);
    opacity.onchange = () => history.run(setProp(node, "alpha", Number(opacity.value)));
    //#endregion

    if (node.type === "layer") {
      //#region color control
      // configure label for color picker
      const colorLabel = mkEl("label", { textContent: "Color " }, tools);
      
      // configure color picker
      const color = mkEl("input", { type: "color" }, colorLabel);
      color.value = `#${((node.color ?? 0) & 0xffffff).toString(16).padStart(6, "0")}`;
      color.onchange = () =>
        history.run(setProp(node, "color", 0xff000000 | parseInt(color.value.slice(1), 16)));
      
      // configure color reset button 
      mkButton("Original color", () => history.run(setProp(node, "color", null)), tools, node.color === null);
      //#endregion
    }
  }
  container.replaceChildren(tools, tree);
}
