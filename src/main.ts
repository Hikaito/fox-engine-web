import "./style.css";
import { importZip, type Project } from "./modules/io/importZip";
import { exportInstance, exportProject, readInstance } from "./modules/io/saveFiles";
import { clearAll, load, save } from "./modules/io/storage";
import {
  cloneNode, createFolder, createInstance, createLayer, imagePaths, loadDoc, type Doc, type Node,
} from "./modules/document/nodes";
import { History } from "./modules/action/history";
import { renderLayerView } from "./modules/ui/layerView";
import { render, type Bitmaps } from "./modules/ui/preview";
import { renderProjectMenu } from "./modules/ui/projectMenu";

interface Loaded { project: Doc; files: Map<string, Uint8Array> }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("canvas");

let loaded: Loaded | null = null;
let instance: Doc | null = null;
let images: Bitmaps = new Map();
let selected: Node | null = null;

const report = (error: unknown) => {
  $("status").textContent = `That didn’t work: ${(error as Error).message}`;
};

function refresh() {
  if (!instance) return;
  render(canvas, instance.root, images);
  renderLayerView($("layers"), instance.root, history, selected, (node) => { selected = node; refresh(); });
  save("instance", instance).catch(report); // every change passes through here
}
const history = new History(refresh);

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

/** Decode the images, then display a project with the given or a new instance. */
async function useProject(next: Loaded, saved?: Doc) {
  const bitmaps: Bitmaps = new Map();
  for (const [id, path] of imagePaths(next.project)) {
    const bytes = next.files.get(path);
    if (!bytes) throw new Error(`The zip is missing ${path}.`);
    bitmaps.set(id, await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" })));
  }
  if (bitmaps.size === 0) throw new Error("No PNG images were found.");

  loaded = next;
  images = bitmaps;
  canvas.width = Math.max(...[...images.values()].map((i) => i.width));
  canvas.height = Math.max(...[...images.values()].map((i) => i.height));
  renderProjectMenu($("menu"), next.project.root, addNodes);
  show(saved?.projectId === next.project.projectId ? saved : createInstance(next.project, next.project.name));
  for (const id of ["openInstance", "saveInstance", "saveProject", "saveImage"]) {
    $<HTMLButtonElement>(id).disabled = false;
  }
}

async function openProject(file: File) {
  const zip = await importZip(file);
  const next = { project: findProject(zip), files: zip.files };
  await useProject(next);
  await save("project", next);
}

async function restore() {
  const stored = await load<Loaded>("project");
  if (!stored) return;
  await useProject(stored, await load<Doc>("instance"));
  $("status").textContent = `Restored “${stored.project.name}”.`;
}

async function attempt(action: () => void | Promise<void>, success: string) {
  try {
    await action();
    $("status").textContent = success;
  } catch (error) {
    report(error);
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
$("reset").onclick = async () => {
  if (!confirm("Start a new project? Anything you haven’t exported will be lost.")) return;
  try {
    await clearAll();
    location.reload();
  } catch (error) {
    report(error);
  }
};
$("saveImage").onclick = () => {
  canvas.toBlob((blob) => {
    if (!blob) return report(new Error("The image couldn’t be created."));
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${instance!.name}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $("status").textContent = "Image exported.";
  }, "image/png");
};

restore().catch(report);
