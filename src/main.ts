import "./style.css";
import { importZip, type Project } from "./modules/io/importZip";
import {
  copyInto, createFolder, createInstance, createLayer, imagePaths, loadDoc, type Doc, type Node,
} from "./modules/document/nodes";
import { History } from "./modules/action/history";
import { renderLayerView } from "./modules/ui/layerView";
import { render, type Bitmaps } from "./modules/ui/preview";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLInputElement>("file");
const status = $("status");
const layers = $("layers");
const add = $<HTMLSelectElement>("add");
const canvas = $<HTMLCanvasElement>("canvas");

let project: Doc;
let instance: Doc | null = null;
let images: Bitmaps = new Map();
let choices: Node[] = [];
let selected: Node | null = null;

function refresh() {
  if (!instance) return;
  render(canvas, instance.root, images);
  renderLayerView(layers, instance.root, history, selected, (node) => { selected = node; refresh(); });
}
const history = new History(refresh);

// Use the zip's project file if it has one; otherwise list every PNG as a layer.
function findProject(zip: Project): Doc {
  for (const [path, bytes] of zip.files) {
    if (!/\.(json|txt)$/i.test(path)) continue;
    try { return loadDoc(new TextDecoder().decode(bytes)); } catch { /* not a project file */ }
  }
  const root = createFolder("root");
  root.children = [...zip.files.keys()]
    .filter((p) => /\.png$/i.test(p))
    .sort()
    .map((p) => createLayer(p.split("/").pop()!.replace(/\.png$/i, ""), p, p));
  return { formatVersion: 1, projectId: crypto.randomUUID(), name: zip.name, root };
}

async function open(file: File) {
  const zip = await importZip(file);
  const next = findProject(zip);
  const loaded: Bitmaps = new Map();
  for (const [id, path] of imagePaths(next)) {
    const bytes = zip.files.get(path);
    if (!bytes) throw new Error(`The zip is missing ${path}.`);
    loaded.set(id, await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" })));
  }
  if (loaded.size === 0) throw new Error("No PNG images were found.");

  project = next;
  images = loaded;
  instance = createInstance(project, project.name);
  for (const node of project.root.children) {
    copyInto(project, node, instance, instance.root, instance.root.children.length);
  }
  selected = null;
  history.clear();
  canvas.width = Math.max(...[...images.values()].map((i) => i.width));
  canvas.height = Math.max(...[...images.values()].map((i) => i.height));

  choices = [];
  add.replaceChildren(new Option("Add from project…", ""));
  const list = (nodes: Node[], depth: number) => nodes.forEach((node) => {
    add.add(new Option("\u00a0\u00a0".repeat(depth) + node.name, String(choices.push(node) - 1)));
    if (node.type === "folder") list(node.children, depth + 1);
  });
  list(project.root.children, 0);
  add.disabled = false;
  refresh();
}

add.onchange = () => {
  const node = choices[Number(add.value)];
  if (!instance || add.value === "" || !node) return;
  const root = instance.root;
  const copy = copyInto(project, node, instance, root);
  root.children.shift(); // take it back out so the command below owns the insert
  selected = copy;
  history.run({
    execute: () => { root.children.unshift(copy); },
    undo: () => { root.children.splice(root.children.indexOf(copy), 1); },
  });
  add.value = "";
};

input.onchange = async () => {
  const file = input.files?.[0];
  if (!file) return;
  status.textContent = `Importing ${file.name}…`;
  try {
    await open(file);
    status.textContent = `Imported “${project.name}” with ${images.size} images.`;
  } catch (error) {
    status.textContent = `Couldn’t import ${file.name}: ${(error as Error).message}`;
  }
  input.value = "";
};
