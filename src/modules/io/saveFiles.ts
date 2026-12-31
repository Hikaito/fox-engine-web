import { strToU8, zipSync, type Zippable } from "fflate";
import {type Doc } from "../document/nodes";
import { imagePaths, saveDoc } from "../document/operations";
import { imageKey, sources } from "../document/sources";
import {type Loaded} from "./ioCore.ts";

// download core function
function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]/g, "_");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// download save file of doc object
export function exportInstance(instance: Doc) {
  download(`${instance.name}.instance.json`, saveDoc(instance), "application/json");
}

// merge an instance and all its resources into a new, self-contained project
export function exportProject(instance: Doc, projects: Loaded[]) {
  const doc: Doc = { ...structuredClone(instance), projectId: crypto.randomUUID() };  // generate document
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
