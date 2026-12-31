// action object, representing an action taken in the program
export interface Command { execute(): void; undo(): void }

// history management object 
export class History {
  private done: Command[] = [];
  private undone: Command[] = [];
  constructor(private onChange: () => void) {}

  // execute a command
  run(command: Command) {
    command.execute();
    this.done.push(command);
    this.undone = [];
    this.onChange();
  }
  // undo last command
  undo() {
    const c = this.done.pop();
    if (c) { c.undo(); this.undone.push(c); this.onChange(); }
  }
  // redo last undone command
  redo() {
    const c = this.undone.pop();
    if (c) { c.execute(); this.done.push(c); this.onChange(); }
  }
  // wipe command lists
  clear() { this.done = []; this.undone = []; }
}

// attribute alteration function, provides for setting and resetting a value
export function setProp<T, K extends keyof T>(target: T, key: K, value: T[K]): Command {
  const old = target[key];
  return { execute: () => { target[key] = value; }, undo: () => { target[key] = old; } };
}
