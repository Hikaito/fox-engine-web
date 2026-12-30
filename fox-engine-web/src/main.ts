import "./style.css";
import { importZip, type Project } from "./modules/io/importZip";

const input = document.querySelector<HTMLInputElement>("#file")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const menu = document.querySelector<HTMLElement>("#menu")!;

function showStatus(message: string, kind: "info" | "success" | "error") {
  status.textContent = message;
  status.dataset.kind = kind;
}

function renderTree(project: Project) {
  const top = document.createElement("ul");
  const folders = new Map<string, HTMLUListElement>([["", top]]);

  for (const path of [...project.files.keys()].sort()) {
    const parts = path.split("/");
    const name = parts.pop()!;
    let key = "";
    let list = top;
    for (const part of parts) {
      key += part + "/";
      let child = folders.get(key);
      if (!child) {
        const item = document.createElement("li");
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = part;
        child = document.createElement("ul");
        details.open = true;
        details.append(summary, child);
        item.append(details);
        list.append(item);
        folders.set(key, child);
      }
      list = child;
    }
    const leaf = document.createElement("li");
    leaf.textContent = name;
    list.append(leaf);
  }

  const heading = document.createElement("h2");
  heading.textContent = project.name;
  menu.replaceChildren(heading, top);
}

input.addEventListener("change", async () => {
  const file = input.files?.[0];
  if (!file) return;
  showStatus(`Importing ${file.name}…`, "info");
  try {
    const project = await importZip(file);
    renderTree(project);
    const n = project.files.size;
    showStatus(`Imported “${project.name}” with ${n} ${n === 1 ? "file" : "files"}.`, "success");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    showStatus(`Couldn’t import ${file.name}: ${reason}`, "error");
  } finally {
    input.value = ""; // lets the same file be chosen again
  }
});
