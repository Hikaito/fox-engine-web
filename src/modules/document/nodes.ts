// One format for both projects (master copies) and instances (save files).

export type NodeId = string;        // identifies one node in one document
export type ImageId = string;       // identifies an image; several layers may share it
export type Node = Layer | Folder;  // type value of a node

// core --------------------------------------------
interface NodeBase {
  id: NodeId;       // ID of node object
  name: string;     // name of node object, default to image name
  alpha: number;    // 0..1, opacity value
  visible: boolean; // toggle for visibility
  clip: boolean;    // toggle for clip to layer below
}

export interface ImageSource {
  image: ImageId;       // ID of an image, linking abstractly to a path
  filePath?: string;    // path in the zip, using "/"; required in projects, ignored in instances
  projectId?: string;   // specific project an image comes from 
}

// expansions ----------------------------------------------
export interface Layer extends NodeBase, ImageSource {
  type: "layer";        // type as layer (needed for json unpacking)
  color: number | null; // signed 32-bit ARGB; null = original colors; fill color of layer
}

export interface Folder extends NodeBase {
  type: "folder";           // type as folder (needed for json unpacking)
  children: Node[];         // array of children nested inside; first child is the top of the stack
  expanded: boolean;        // cosmetic value for layer display; only used in instance view
  clipImage: ImageSource | null; // the old intersect_clip + intersect_image
}

// document is root structure of the whole tree
export interface Doc {
  formatVersion: 1;
  projectId: string;                 // which image zip folder this belongs to
  name: string;
  root: Folder;
}

// initializations ----------------------------------
const base = (name: string) => ({
  id: crypto.randomUUID(), name, alpha: 1, visible: true, clip: false,
});

export const createLayer = (name: string, image: ImageId, filePath?: string): Layer => ({
  ...base(name), type: "layer", image, filePath, color: null,
});

export const createFolder = (name: string): Folder => ({
  ...base(name), type: "folder", children: [], expanded: true, clipImage: null,
});

export const createInstance = (project: Doc, name: string): Doc => ({
  formatVersion: 1,
  projectId: project.projectId,
  name,
  root: createFolder("root"),
});

// operations ------------------------------------
/** Deep copy with new node IDs. Image IDs stay the same. */
export function cloneNode(node: Node): Node {
  const id = crypto.randomUUID();
  return node.type === "layer"
    ? { ...node, id }
    : { ...node, id, children: node.children.map(cloneNode) };
}

/** Image ID -> path for a project. Throws if a path is missing or two paths disagree. */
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

/** Copy a layer or a whole folder from the project into an instance. */
export function copyInto(project: Doc, node: Node, instance: Doc, target: Folder, index = 0): Node {
  if (project.projectId !== instance.projectId) {
    throw new Error("That instance belongs to a different project.");
  }
  const copy = cloneNode(node);
  target.children.splice(index, 0, copy);
  return copy;
}

// export to json
export const saveDoc = (doc: Doc): string => JSON.stringify(doc, null, 2);

// import from json
export function loadDoc(text: string): Doc {
  const doc = JSON.parse(text) as Doc;
  if (doc.formatVersion !== 1 || doc.root?.type !== "folder") {
    throw new Error("This isn't a supported project or instance file.");
  }
  return doc;
}