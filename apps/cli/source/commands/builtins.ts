import { registerCommand } from "./registry.js";

registerCommand("clear", {
	description: "Clear chat history",
	handler: () => ({ type: "clear" }),
});

registerCommand("exit", {
	description: "Exit the application",
	handler: () => ({ type: "exit" }),
});

registerCommand("model", {
	description: "Switch the active model (or /model <name> to switch directly)",
	handler: (args) =>
		args.length > 0
			? { type: "set-model", model: args.join(" ") }
			: { type: "open-model-picker" },
});
