import { createFolder} from "../document/nodes";
import type { Folder, Node } from "../document/nodes";
import { History, setProp } from "../services/history";
import { makeButton as mkButton, makeElement as mkEl } from "./shortcuts";

//#region splice
// Replace `count` items at `index` with `items`, undoably.
function splice(folder: Folder, index: number, count: number, ...items: Node[]) {
  let removed: Node[] = [];
  return {
    execute: () => { removed = folder.children.splice(index, count, ...items); },
    undo: () => { folder.children.splice(index, items.length, ...removed); },
  };
}
//#endregion

export function layerTools(
    history: History,
    root: Folder,
    folders: { folder: Folder; label: string }[],
    select: (node: Node) => void,
    found: { node: Node; parent: Folder } | null = null
): HTMLElement {
    const tools = mkEl("div", { className: "tools" });
  
    //#region selection agnostic options
    const agnosticTools = mkEl("div", {className: "buttonRow"}, tools);
    mkButton("Undo", () => history.undo(), agnosticTools);
    mkButton("Redo", () => history.redo(), agnosticTools);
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
    }, agnosticTools);
    //#endregion

    //#region tools for selected items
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

    // #region movement elements
    const movementTools = mkEl("div", {className: "buttonRow"}, tools);
    mkButton("Move up", () => move(index - 1), movementTools, index === 0);
    mkButton("Move down", () => move(index + 1), movementTools, index === parent.children.length - 1);
    // movement options for moving things inside folders
    const moveTo = mkEl("select", { ariaLabel: "Move to folder" }, movementTools);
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
    //#endregion

    //#region deletion
    const deletionTools = mkEl("div", {className: "buttonRow"}, tools);
    if (node.type === "folder") {
        mkButton("Delete", () => history.run(splice(parent, index, 1)), deletionTools);
        mkButton("Delete, keep contents", () => history.run(splice(parent, index, 1, ...node.children)), deletionTools);
    } else {
        mkButton("Delete", () => history.run(splice(parent, index, 1)), deletionTools);
    }
    //#endregion

    //#region opacity
    const interactionTools = mkEl("div", {className: "buttonRow"}, tools);
    // configure label for opacity
    const opacityLabel = mkEl("label", { textContent: "Opacity " }, interactionTools);
    // opacity slider
    const opacity = mkEl("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(node.alpha) }, opacityLabel);
    opacity.onchange = () => history.run(setProp(node, "alpha", Number(opacity.value)));
    //#endregion
    // configure clipping toggle
    mkButton(node.clip ? "Unclip" : "Clip to below", () => history.run(setProp(node, "clip", !node.clip)), interactionTools);


    if (node.type === "layer") {
        //#region color control
        const colorTools = mkEl("div", {className: "buttonRow"}, tools);

        // configure label for color picker
        const colorLabel = mkEl("label", { textContent: "Color " }, colorTools);
        
        // configure color picker
        const color = mkEl("input", { type: "color" }, colorLabel);
        color.value = `#${((node.color ?? 0) & 0xffffff).toString(16).padStart(6, "0")}`;
        color.onchange = () =>
            history.run(setProp(node, "color", 0xff000000 | parseInt(color.value.slice(1), 16)));
        
        // configure color reset button 
        mkButton("Original color", () => history.run(setProp(node, "color", null)), colorTools, node.color === null);
        //#endregion
    } 
  }
  //#endregion
  return tools;
}