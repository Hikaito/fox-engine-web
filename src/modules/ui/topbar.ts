export type MakeButton = (
  text: string,
  action: () => void,
  parent: HTMLElement,
  visible?: boolean,
) => unknown;

export interface TopbarActions {
  addProject(file: File): void | Promise<void>;
  importInstance(file: File): void | Promise<void>;
  exportInstance(): void | Promise<void>;
  exportProject(): void | Promise<void>;
  exportImage(): void | Promise<void>;
  reset(): void | Promise<void>;
}

/** Open the file chooser and pass on the chosen file. */
function pickFile(accept: string, handle: (file: File) => void | Promise<void>) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) handle(file);
  };
  input.click();
}

export function createTopbar(parent: HTMLElement, makeButton: MakeButton, actions: TopbarActions) {
  // The project menu is created once, so redrawing the buttons doesn't erase it.
  const dropdown = document.createElement("details");
  dropdown.className = "dropdown";
  const summary = document.createElement("summary");
  summary.textContent = "Project menu";
  const menu = document.createElement("div");
  menu.id = "menu";
  menu.textContent = "Import a project first.";
  dropdown.append(summary, menu);

  const before = document.createElement("span");
  const after = document.createElement("span");
  before.style.display = after.style.display = "contents";
  parent.replaceChildren(before, dropdown, after);

  /** Redraw the buttons. Pass true once a project is loaded. */
  function update(hasProject: boolean) {
    before.replaceChildren();
    after.replaceChildren();
    makeButton("Add project", () => pickFile(".zip", actions.addProject), before);
    makeButton("Import instance", () => pickFile(".json", actions.importInstance), after, hasProject);
    makeButton("Export instance", () => actions.exportInstance(), after, hasProject);
    makeButton("Export as project", () => actions.exportProject(), after, hasProject);
    makeButton("Export image", () => actions.exportImage(), after, hasProject);
    makeButton("New project", () => actions.reset(), after);
  }

  update(false);
  return { menu, update };
}