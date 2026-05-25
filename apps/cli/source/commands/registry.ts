import type { CommandAction, CommandDefinition } from "./types.js";

const _registry = new Map<string, CommandDefinition>();

export function registerCommand(name: string, def: CommandDefinition): void {
	_registry.set(name, def);
}

export function dispatch(name: string, args: string[]): CommandAction {
	const def = _registry.get(name);
	if (!def) {
		return { type: "error", message: `Unknown command: /${name}` };
	}
	return def.handler(args);
}

export function getCommands(): ReadonlyMap<string, CommandDefinition> {
	return _registry;
}
