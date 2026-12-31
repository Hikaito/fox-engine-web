import type{Doc, ImageSource, ImageId, Node, Folder} from "./nodes.ts";
import {cloneNode} from "./nodes.ts";

// export doc to json
export const saveDoc = (doc: Doc): string => JSON.stringify(doc, null, 2);

// import doc from json
export function loadDoc(text: string): Doc {
  const doc = JSON.parse(text) as Doc;
  if (doc.formatVersion !== 1 || doc.root?.type !== "folder") {
    throw new Error("This isn't a supported project or instance file.");
  }
  return doc;
}

//Maps Image ID -> path for a project. Throws if a path is missing or two paths disagree.
export function imagePaths(project: Doc): Map<ImageId, string> {
  const paths = new Map<ImageId, string>();
  const add = ({ image, filePath }: ImageSource) => {
    if (!filePath) throw new Error(`Image ${image} has no file path.`);
    if ((paths.get(image) ?? filePath) !== filePath) {
      throw new Error(`Image ${image} points to two different files.`);
    }
    paths.set(image, filePath);
  };
  const visit = (node: Node) => {
    if (node.type === "layer") return add(node);
    if (node.clipImage) add(node.clipImage);
    node.children.forEach(visit);
  };
  visit(project.root);
  return paths;
}

// Copy a layer or a whole folder from a project into an instance.
export function copyInto(project: Doc, node: Node, instance: Doc, target: Folder, index = 0): Node {
  if (project.projectId !== instance.projectId) {
    throw new Error("That instance belongs to a different project.");
  }
  const copy = cloneNode(node);
  target.children.splice(index, 0, copy);
  return copy;
}