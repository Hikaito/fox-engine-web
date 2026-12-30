import type { Folder, Node } from "../document/nodes";
import { History, setProp } from "../action/history";

// shortcut funtion for writing an element in html
const mkEl = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), props);

export function renderLayerView(
  container: HTMLElement,
  root: Folder,
  history: History,
  selected: Node | null,
  select: (node: Node) => void,
) {
  let found: { node: Node; parent: Folder } | null = null;

  const list = (parent: Folder): HTMLUListElement => {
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
        if (node.expanded) li.append(list(node));
        else if (selected) list(node); // still locate a hidden selection
      }
      ul.append(li);
    }
    return ul;
  };

  const tree = list(root);
  const tools = mkEl("div", { className: "tools" });
  const mkButton = (text: string, action: () => void, disabled = false) => {
    const b = mkEl("button", { textContent: text, disabled });
    b.onclick = action;
    tools.append(b);
  };
  mkButton("Undo", () => history.undo());
  mkButton("Redo", () => history.redo());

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
    mkButton("Move up", () => move(index - 1), index === 0);
    mkButton("Move down", () => move(index + 1), index === parent.children.length - 1);
    mkButton("Delete", () => history.run({
      execute: () => { parent.children.splice(index, 1); },
      undo: () => { parent.children.splice(index, 0, node); },
    }));

    // configure clipping toggle
    mkButton(node.clip ? "Unclip" : "Clip to below", () => history.run(setProp(node, "clip", !node.clip)));

    // configure opacity and label
    const opacity = mkEl("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(node.alpha) });
    opacity.onchange = () => history.run(setProp(node, "alpha", Number(opacity.value)));
    const opacityLabel = mkEl("label", { textContent: "Opacity " });
    opacityLabel.append(opacity);
    tools.append(opacityLabel);

    if (node.type === "layer") {
      //#region color control
      // configure color picker
      const color = mkEl("input", { type: "color" });
      color.value = `#${((node.color ?? 0) & 0xffffff).toString(16).padStart(6, "0")}`;
      color.onchange = () =>
        history.run(setProp(node, "color", 0xff000000 | parseInt(color.value.slice(1), 16)));

      // configure label for color picker
      const colorLabel = mkEl("label", { textContent: "Color " });

      colorLabel.append(color);
      tools.append(colorLabel);

      // configure color reset button 
      mkButton("Original color", () => history.run(setProp(node, "color", null)), node.color === null);
      //#endregion
    }
  }
  container.replaceChildren(tools, tree);
}
