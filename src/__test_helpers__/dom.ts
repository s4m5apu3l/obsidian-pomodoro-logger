/**
 * jsdom lacks the Obsidian DOM helpers (createDiv, setText, toggleClass ...).
 * These shims mirror the contract the plugin code relies on.
 */
export function shimObsidianDom(): void {
	const proto = HTMLElement.prototype as any;

	proto.empty = function (): void {
		while (this.firstChild) {
			this.removeChild(this.firstChild);
		}
	};

	proto.addClass = function (...classes: string[]): void {
		this.classList.add(...classes);
	};

	proto.removeClass = function (...classes: string[]): void {
		this.classList.remove(...classes);
	};

	proto.toggleClass = function (cls: string, value?: boolean): void {
		if (value === undefined) {
			this.classList.toggle(cls);
			return;
		}
		this.classList.toggle(cls, value);
	};

	proto.setText = function (text: string): void {
		this.textContent = text;
	};

	proto.createDiv = function (options?: any): HTMLElement {
		return this.createEl("div", options);
	};

	proto.createEl = function (tag: string, options?: any): HTMLElement {
		const element = document.createElement(tag);
		if (options?.cls) {
			element.className = options.cls;
		}
		if (options?.text !== undefined) {
			element.textContent = options.text;
		}
		if (options?.attr) {
			Object.entries(options.attr).forEach(([key, value]) => {
				element.setAttribute(key, String(value));
			});
		}
		if (options?.type) {
			element.setAttribute("type", options.type);
		}
		if (options?.placeholder) {
			element.setAttribute("placeholder", options.placeholder);
		}
		if (options?.value !== undefined) {
			(element as HTMLInputElement).value = String(options.value);
		}
		this.appendChild(element);
		return element;
	};
}
