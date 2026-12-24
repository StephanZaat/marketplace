/// <reference types="vitest/globals" />
import "@testing-library/jest-dom/vitest";

// jsdom has no modal dialogs yet; open/closed is all the tests need.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
