import type { Folder, Node } from "../document/nodes";
import { History, setProp } from "../action/history";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) =>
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
    const ul = el("ul");
    for (const node of parent.children) {
      if (node === selected) found = { node, parent };
      const li = el("li");
      const eye = el("input", { type: "checkbox", checked: node.visible, ariaLabel: `Show ${node.name}` });
      eye.onchange = () => history.run(setProp(node, "visible", eye.checked));
      const name = el("button", {
        textContent: `${node.clip ? "↳ " : ""}${node.type === "folder" ? "📁 " : ""}${node.name}`,
        className: node === selected ? "selected" : "",
      });
      name.onclick = () => select(node);
      li.append(eye, name);
      if (node.type === "folder") {
        const toggle = el("button", { textContent: node.expanded ? "▾" : "▸", ariaLabel: "Expand or collapse" });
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
  const tools = el("div", { className: "tools" });
  const button = (text: string, action: () => void, disabled = false) => {
    const b = el("button", { textContent: text, disabled });
    b.onclick = action;
    tools.append(b);
  };
  button("Undo", () => history.undo());
  button("Redo", () => history.redo());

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
    button("Move up", () => move(index - 1), index === 0);
    button("Move down", () => move(index + 1), index === parent.children.length - 1);
    button("Delete", () => history.run({
      execute: () => { parent.children.splice(index, 1); },
      undo: () => { parent.children.splice(index, 0, node); },
    }));
    button(node.clip ? "Unclip" : "Clip to below", () => history.run(setProp(node, "clip", !node.clip)));

    const opacity = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(node.alpha) });
    opacity.onchange = () => history.run(setProp(node, "alpha", Number(opacity.value)));
    const opacityLabel = el("label", { textContent: "Opacity " });
    opacityLabel.append(opacity);
    tools.append(opacityLabel);

    if (node.type === "layer") {
      const color = el("input", { type: "color" });
      color.value = `#${((node.color ?? 0) & 0xffffff).toString(16).padStart(6, "0")}`;
      color.onchange = () =>
        history.run(setProp(node, "color", 0xff000000 | parseInt(color.value.slice(1), 16)));
      const colorLabel = el("label", { textContent: "Color " });
      colorLabel.append(color);
      tools.append(colorLabel);
      button("Original color", () => history.run(setProp(node, "color", null)), node.color === null);
    }
  }
  container.replaceChildren(tools, tree);
}
