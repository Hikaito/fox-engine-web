// element creation function
export const makeElement = <K extends keyof HTMLElementTagNameMap>(
    tag: K, 
    props: Partial<HTMLElementTagNameMap[K]> = {},
    parent?: HTMLElement
): HTMLElementTagNameMap[K] => {
        const b = Object.assign(document.createElement(tag), props);
        if (parent) parent.append(b);
        return b;
};

// button creation function
export const makeButton = (
    text: string, 
    action: () => void, 
    parent?: HTMLElement,
    disabled = false
    ) => {
        const b = makeElement("button", { textContent: text, disabled });
        b.onclick = action;
        if (parent) parent.append(b);
        return b;
};