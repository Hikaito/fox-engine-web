import { strToU8, zipSync, type Zippable } from "fflate";
import { imagePaths, loadDoc, saveDoc, type Doc, type Node } from "../document/nodes";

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

/** Zip the instance as a new project, with only the images it uses. */
export function exportProject(instance: Doc, project: Doc, files: Map<string, Uint8Array>) {
  const paths = imagePaths(project);
  const doc: Doc = { ...structuredClone(instance), projectId: crypto.randomUUID() };
  const zip: Zippable = {};

  const include = (image: string) => {
    const path = paths.get(image)!;
    zip[path] = [files.get(path)!, { level: 0 }]; // PNGs are already compressed
    return path;
  };
  const visit = (node: Node) => {
    if (node.type === "layer") node.filePath = include(node.image);
    else {
      if (node.clipImage) node.clipImage.filePath = include(node.clipImage.image);
      node.children.forEach(visit);
    }
  };
  visit(doc.root);
  zip["project.json"] = strToU8(saveDoc(doc));
  download(`${doc.name}.zip`, new Uint8Array(zipSync(zip)), "application/zip");
}

/** Read an instance file and check that it fits the loaded project. */
export async function readInstance(file: File, project: Doc): Promise<Doc> {
  const doc = loadDoc(await file.text());
  if (doc.projectId !== project.projectId) throw new Error("It belongs to a different project.");
  const known = imagePaths(project);
  const check = (node: Node) => {
    const ids = node.type === "layer" ? [node.image] : node.clipImage ? [node.clipImage.image] : [];
    if (ids.some((id) => !known.has(id))) throw new Error(`The project has no image for "${node.name}".`);
    if (node.type === "folder") node.children.forEach(check);
  };
  check(doc.root);
  return doc;
}
