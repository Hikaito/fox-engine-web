import {type Doc, createLayer} from "../document/nodes";
import { imagePaths, loadDoc } from "../document/operations";
import { imageKey, sources, stamp } from "../document/sources";
import {type Loaded, type Project} from "./ioCore.ts";
import { unzip, type Unzipped } from "fflate";
import { createFolder} from "../document/nodes";


// evaluate a file's path
const isJunk = (path: string) =>
  path.endsWith("/") || path.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(path);

// import zip file as a project
export async function importZip(file: File): Promise<Project> {
  const data = new Uint8Array(await file.arrayBuffer());
  const entries = await new Promise<Unzipped>((resolve, reject) =>
    unzip(data, { filter: (f) => !isJunk(f.name) }, (err, out) => (err ? reject(err) : resolve(out))),
  );
  const paths = Object.keys(entries);
  if (paths.length === 0) throw new Error("The zip has no files in it.");

  // If everything sits in one top folder, that folder is the project.
  const root = paths[0].split("/")[0] + "/";
  const wrapped = paths.every((p) => p.startsWith(root));

  return {
    name: wrapped ? root.slice(0, -1) : file.name.replace(/\.zip$/i, ""),
    files: new Map(paths.map((p) => [wrapped ? p.slice(root.length) : p, entries[p]])),
  };
}

// Read an instance file and check that every image it needs is loaded.
export async function readInstance(file: File, projects: Loaded[]): Promise<Doc> {
  const doc = loadDoc(await file.text());
  stamp(doc.root, doc.projectId);
  const known = new Set(projects.flatMap(({ project }) =>
    [...imagePaths(project).keys()].map((image) => imageKey({ image, projectId: project.projectId }))));
  const missing = sources(doc.root).find((s) => !known.has(imageKey(s)));
  if (missing) throw new Error(`Import the project with ID “${missing.projectId}” first.`);
  return doc;
}

// import zip as project
export function findProject(zip: Project): Doc {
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
