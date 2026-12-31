import "./style.css";
import { exportInstance, exportProject } from "./modules/io/saveFiles";
import { readInstance, importZip, findProject } from "./modules/io/loadFiles";
import { type Loaded} from "./modules/io/ioCore";
import { clearAll, load, save } from "./modules/services/storage.ts";
import { cloneNode, createFolder, createInstance, type Doc, type Node } from "./modules/document/nodes";
import { imagePaths} from "./modules/document/operations.ts";
import { imageKey, stamp } from "./modules/document/sources";
import { History } from "./modules/services/history.ts";
import { renderLayerView } from "./modules/ui/layerView";
import { render, type Bitmaps } from "./modules/services/preview.ts";
import { renderProjectMenu } from "./modules/ui/projectMenu";
import { createTopbar} from "./modules/ui/topbar";
import { makeButton} from "./modules/ui/shortcuts.ts";
import { saveImage } from "./modules/io/saveImage.ts";

//#region "global constants"
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("canvas");
const images: Bitmaps = new Map();
const history = new History(refresh);
let projects: Loaded[] = [];
let instance: Doc | null = null;
let selected: Node | null = null;
const report = (error: unknown) => {$("status").textContent = `That didn’t work: ${(error as Error).message}`;};
//#endregion

//#region display functions
function refresh() {
  if (!instance) return;
  render(canvas, instance.root, images);
  renderLayerView($("layers"), instance.root, history, selected, (node) => { selected = node; refresh(); });
  save("instance", instance).catch(report);
}

function show(next: Doc) {
  stamp(next.root, next.projectId); // for instances saved before multiple projects
  instance = next;
  selected = null;
  history.clear();
  refresh();
  topbar.update(projects.length > 0);
}
//#endregion

//#region topbar setup
const topbar = createTopbar(document.getElementById("topbar")!, {
  addProject: (file) => attempt(() => openProject(file), "Project added."),
  importInstance: (file) => attempt(async () => show(await readInstance(file, projects)), "Instance imported."),
  exportInstance: () => attempt(() => exportInstance(instance!), "Instance exported."),
  exportProject: () => attempt(() => exportProject(instance!, projects), "Project exported."),
  exportImage: () => attempt(() => saveImage(canvas, instance!.name), "Image exported."),
  reset: () => resetProject(clearAll).catch(report),
});

async function attempt(action: () => void | Promise<void>, success: string) {
  try {
    await action();
    $("status").textContent = success;
  } catch (error) {
    report(error);
  }
}
//#endregion

//#region project action controls
// add nodes from a project to an instance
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

//Decode a project's images and add it. The same project ID replaces the old copy.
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
  renderProjectMenu(topbar.menu, menu, addNodes);
}

async function openProject(file: File) {
  const zip = await importZip(file);
  const project = findProject(zip);
  await addProject({ project, files: zip.files });
  if (instance) refresh();
  else show(createInstance(project, project.name));
  await save("projects", projects);
}

export async function resetProject(clearAll: () => Promise<unknown>) {
  if (!confirm("Start a new project? Anything you haven’t exported will be lost.")) return;
  await clearAll();
  location.reload();
}
//#endregion

//#region load info from browser save state (must stay at bottom)
async function restore() {
  const stored = await load<Loaded[]>("projects");
  if (!stored?.length) return;
  for (const project of stored) await addProject(project);
  show((await load<Doc>("instance")) ?? createInstance(stored[0].project, stored[0].project.name));
  $("status").textContent = "Your work was restored.";
}

restore().catch(report);
//#endregion