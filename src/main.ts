import "./style.css";
import { exportInstance, exportProject } from "./modules/io/saveFiles";
import { readInstance, importZip } from "./modules/io/loadFiles";
import { type Loaded, type Project} from "./modules/io/ioCore";
import { clearAll, load, save } from "./modules/io/storage";
import { cloneNode, createFolder, createInstance, createLayer, type Doc, type Node } from "./modules/document/nodes";
import { loadDoc, imagePaths} from "./modules/document/operations.ts";
import { imageKey, stamp } from "./modules/document/sources";
import { History } from "./modules/action/history";
import { renderLayerView } from "./modules/ui/layerView";
import { render, type Bitmaps } from "./modules/ui/preview";
import { renderProjectMenu } from "./modules/ui/projectMenu";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("canvas");

let projects: Loaded[] = [];
let instance: Doc | null = null;
const images: Bitmaps = new Map();
let selected: Node | null = null;

const report = (error: unknown) => {
  $("status").textContent = `That didn’t work: ${(error as Error).message}`;
};

function refresh() {
  if (!instance) return;
  render(canvas, instance.root, images);
  renderLayerView($("layers"), instance.root, history, selected, (node) => { selected = node; refresh(); });
  save("instance", instance).catch(report);
}
const history = new History(refresh);

function show(next: Doc) {
  stamp(next.root, next.projectId); // for instances saved before multiple projects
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

/** Decode a project's images and add it. The same project ID replaces the old copy. */
async function addProject(next: Loaded) {
  const id = next.project.projectId;
  stamp(next.project.root, id);
  const decoded: Bitmaps = new Map();
  for (const [image, path] of imagePaths(next.project)) {
    const bytes = next.files.get(path);
    if (!bytes) throw new Error(`The zip is missing ${path}.`);
    decoded.set(imageKey({ image, projectId: id }),
      await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" })));
  }
  if (decoded.size === 0) throw new Error("No PNG images were found.");

  for (const [key, bitmap] of decoded) images.set(key, bitmap);
  projects = [...projects.filter((p) => p.project.projectId !== id), next];
  canvas.width = Math.max(...[...images.values()].map((i) => i.width));
  canvas.height = Math.max(...[...images.values()].map((i) => i.height));

  // The menu shows each project as a top-level folder.
  const menu = createFolder("menu");
  menu.children = projects.map(({ project }) => ({ ...project.root, name: project.name }));
  renderProjectMenu($("menu"), menu, addNodes);
  for (const button of ["openInstance", "saveInstance", "saveProject"]) {
    $<HTMLButtonElement>(button).disabled = false;
  }
}

async function openProject(file: File) {
  const zip = await importZip(file);
  const project = findProject(zip);
  await addProject({ project, files: zip.files });
  if (instance) refresh();
  else show(createInstance(project, project.name));
  await save("projects", projects);
}

async function restore() {
  const stored = await load<Loaded[]>("projects");
  if (!stored?.length) return;
  for (const project of stored) await addProject(project);
  show((await load<Doc>("instance")) ?? createInstance(stored[0].project, stored[0].project.name));
  $("status").textContent = "Your work was restored.";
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

onPick("file", openProject, "Project added. Pick items from the Project menu.");
onPick("instanceFile", async (file) => show(await readInstance(file, projects)), "Instance imported.");

$("openInstance").onclick = () => $("instanceFile").click();
$("saveInstance").onclick = () => attempt(() => exportInstance(instance!), "Instance exported.");
$("saveProject").onclick = () => attempt(() => exportProject(instance!, projects), "Project exported.");
$("reset").onclick = async () => {
  if (!confirm("Start a new project? Anything you haven’t exported will be lost.")) return;
  try {
    await clearAll();
    location.reload();
  } catch (error) {
    report(error);
  }
};

restore().catch(report);
