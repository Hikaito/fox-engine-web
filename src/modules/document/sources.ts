import type { ImageSource, Node } from "./nodes";

// retrieve Every image reference under a node: layers and folder clip images.
export function sources(node: Node): ImageSource[] {
  if (node.type === "layer") return [node];
  return [...(node.clipImage ? [node.clipImage] : []), ...node.children.flatMap(sources)];
}

// Record which project each image comes from, where not already set.
export function stamp(node: Node, projectId: string) {
  for (const s of sources(node)) s.projectId ??= projectId;
}

/** Image IDs are only unique within a project, so look images up by both. */
export const imageKey = (s: ImageSource) => `${s.projectId}/${s.image}`;
