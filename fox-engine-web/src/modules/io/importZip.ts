import { unzip, type Unzipped } from "fflate";

export interface Project {
  name: string;
  files: Map<string, Uint8Array>; // path inside the project -> contents
}

const isJunk = (path: string) =>
  path.endsWith("/") || path.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(path);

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
