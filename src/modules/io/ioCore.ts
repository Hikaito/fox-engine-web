import {type Doc } from "../document/nodes";

export interface Loaded { project: Doc; files: Map<string, Uint8Array> }
export interface Project {
  name: string;
  files: Map<string, Uint8Array>; // path inside the project -> contents
}