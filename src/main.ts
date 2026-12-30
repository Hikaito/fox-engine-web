import "./style.css";
import { importZip, type Project } from "./modules/io/importZip";
import {
  cloneNode, copyInto, createFolder, createInstance, createLayer, imagePaths, loadDoc, type Doc, type Node,
} from "./modules/document/nodes";
import { History } from "./modules/action/history";
import { renderLayerView } from "./modules/ui/layerView";
import { render, type Bitmaps } from "./modules/ui/preview";
import { exportInstance, exportProject, readInstance } from "./modules/io/saveFiles";
import { renderProjectMenu } from "./modules/ui/projectMenu";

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
let loaded: { project: Doc; files: Map<string, Uint8Array> } | null = null;


function refresh() {
  if (!instance) return;
  render(canvas, instance.root, images);
  renderLayerView(layers, instance.root, history, selected, (node) => { selected = node; refresh(); });
}
const history = new History(refresh);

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

function show(next: Doc) {
  instance = next;
  selected = null;
  history.clear();
  refresh();
}

function addNodes(nodes: Node[]) {
  if (!instance) return;
  const root = instance.root;
  const copies = nodes.map(cloneNode);
  selected = copies[0] ?? null;
  history.run({
    execute: () => { root.children.unshift(...copies); },
    undo: () => { root.children = root.children.filter((n) => !copies.includes(n)); },
  });
}

// Use the zip's project file if it has one; otherwise list every PNG as a layer.
function findProject(zip: Project): Doc {
  const candidates = ["project.json", ...zip.files.keys()].filter((p) => /\.(json|txt)$/i.test(p));
  for (const path of candidates) {
    const bytes = zip.files.get(path);
    if (!bytes) continue;
    try { return loadDoc(new TextDecoder().decode(bytes)); } catch { /* not a project file */ }
  }

  const root = createFolder("root");
  const folders = new Map([["", root]]);
  for (const path of [...zip.files.keys()].filter((p) => /\.png$/i.test(p)).sort()) {
    const parts = path.split("/");
    const fileName = parts.pop()!;
    let parent = root;
    let key = "";
    for (const part of parts) {
      key += `${part}/`;
      let folder = folders.get(key);
      if (!folder) {
        folder = createFolder(part);
        folders.set(key, folder);
        parent.children.push(folder);
      }
      parent = folder;
    }
    parent.children.push(createLayer(fileName.replace(/\.png$/i, ""), path, path));
  }
  return { formatVersion: 1, projectId: `png:${zip.name}`, name: zip.name, root };
}
// function findProject(zip: Project): Doc {
//   const candidates = ["project.json", ...zip.files.keys()].filter((p) => /\.(json|txt)$/i.test(p));
//   for (const path of candidates) {
//     const bytes = zip.files.get(path);
//     if (!bytes) continue;
//     try { return loadDoc(new TextDecoder().decode(bytes)); } catch { /* not a project file */ }
//   }
//   // No project file: every PNG becomes a layer. The ID stays the same on re-import.
//   const root = createFolder("root");
//   root.children = [...zip.files.keys()]
//     .filter((p) => /\.png$/i.test(p))
//     .sort()
//     .map((p) => createLayer(p.split("/").pop()!.replace(/\.png$/i, ""), p, p));
//   return { formatVersion: 1, projectId: `png:${zip.name}`, name: zip.name, root };
// }

async function openProject(file: File) {
  const zip = await importZip(file);
  const project = findProject(zip);
  const bitmaps: Bitmaps = new Map();
  for (const [id, path] of imagePaths(project)) {
    const bytes = zip.files.get(path);
    if (!bytes) throw new Error(`The zip is missing ${path}.`);
    bitmaps.set(id, await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" })));
  }
  if (bitmaps.size === 0) throw new Error("No PNG images were found.");

  loaded = { project, files: zip.files };
  images = bitmaps;
  canvas.width = Math.max(...[...images.values()].map((i) => i.width));
  canvas.height = Math.max(...[...images.values()].map((i) => i.height));
  renderProjectMenu($("menu"), project.root, addNodes);
  show(createInstance(project, project.name));
  for (const id of ["openInstance", "saveInstance", "saveProject"]) {
    $<HTMLButtonElement>(id).disabled = false;
  }
}

async function attempt(action: () => void | Promise<void>, success: string) {
  try {
    await action();
    $("status").textContent = success;
  } catch (error) {
    $("status").textContent = `That didn’t work: ${(error as Error).message}`;
  }
}

function onPick(id: string, handle: (file: File) => Promise<void>, success: string) {
  const input = $<HTMLInputElement>(id);
  input.onchange = async () => {
    const file = input.files?.[0];
    if (file) await attempt(() => handle(file), success);
    input.value = "";
  };
}

onPick("file", openProject, "Project imported. Add items from the Project menu.");
onPick("instanceFile", async (file) => show(await readInstance(file, loaded!.project)), "Instance imported.");

$("openInstance").onclick = () => $("instanceFile").click();
$("saveInstance").onclick = () => attempt(() => exportInstance(instance!), "Instance exported.");
$("saveProject").onclick = () =>
  attempt(() => exportProject(instance!, loaded!.project, loaded!.files), "Project exported.");
