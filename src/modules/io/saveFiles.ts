import { strToU8, zipSync, type Zippable } from "fflate";
import { imagePaths, loadDoc, saveDoc, type Doc } from "../document/nodes";
import { imageKey, sources, stamp } from "../document/sources";

export interface Loaded { project: Doc; files: Map<string, Uint8Array> }

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]/g, "_");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportInstance(instance: Doc) {
  download(`${instance.name}.instance.json`, saveDoc(instance), "application/json");
}

/** Merge everything the instance uses into one new, self-contained project. */
export function exportProject(instance: Doc, projects: Loaded[]) {
  const doc: Doc = { ...structuredClone(instance), projectId: crypto.randomUUID() };
  const zip: Zippable = {};
  const merged = new Map<string, { image: string; filePath: string }>();

  for (const source of sources(doc.root)) {
    const key = imageKey(source);
    let entry = merged.get(key);
    if (!entry) {
      const from = projects.find((p) => p.project.projectId === source.projectId)!;
      const path = imagePaths(from.project).get(source.image)!;
      let filePath = path;
      for (let n = 2; zip[filePath]; n++) filePath = `extra-${n}/${path}`; // same path in two projects
      zip[filePath] = [from.files.get(path)!, { level: 0 }];
      entry = { image: crypto.randomUUID(), filePath };
      merged.set(key, entry);
    }
    Object.assign(source, entry);
    delete source.projectId;
  }
  zip["project.json"] = strToU8(saveDoc(doc));
  download(`${doc.name}.zip`, new Uint8Array(zipSync(zip)), "application/zip");
}

/** Read an instance file and check that every image it needs is loaded. */
export async function readInstance(file: File, projects: Loaded[]): Promise<Doc> {
  const doc = loadDoc(await file.text());
  stamp(doc.root, doc.projectId);
  const known = new Set(projects.flatMap(({ project }) =>
    [...imagePaths(project).keys()].map((image) => imageKey({ image, projectId: project.projectId }))));
  const missing = sources(doc.root).find((s) => !known.has(imageKey(s)));
  if (missing) throw new Error(`Import the project with ID “${missing.projectId}” first.`);
  return doc;
}
