import type { ParsedInput } from "./types.js";

export function parseInput(raw: string): ParsedInput {
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/")) {
		return { type: "message", content: trimmed };
	}
	const afterSlash = trimmed.slice(1).trim();
	if (!afterSlash) {
		return { type: "message", content: trimmed };
	}
	const [name = "", ...args] = afterSlash.split(/\s+/);
	return { type: "command", name: name.toLowerCase(), args };
}
