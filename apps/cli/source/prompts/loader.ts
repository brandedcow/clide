import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PERSONA, GUARDRAILS } from "./defaults.js";

const TIERS = ["instructions", "rules", "constraints"] as const;
type Tier = (typeof TIERS)[number];

function getPersonasDir(): string {
	const xdgBase = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
	return join(xdgBase, "clide", "prompts", "personas");
}

function parseTag(content: string, tier: Tier): string {
	const matches = [
		...content.matchAll(new RegExp(`<${tier}>([\\s\\S]*?)<\\/${tier}>`, "g")),
	];
	return matches
		.map((m) => m[1]?.trim())
		.filter(Boolean)
		.join("\n\n");
}

export function assemblePrompt(
	personaContent: string,
	coreContents: string[],
): string {
	const allContents = [personaContent, ...coreContents];
	const merged: Record<Tier, string[]> = {
		instructions: [],
		rules: [],
		constraints: [],
	};

	for (const content of allContents) {
		for (const tier of TIERS) {
			const parsed = parseTag(content, tier);
			if (parsed) merged[tier].push(parsed);
		}
	}

	const parts: string[] = [];
	for (const tier of TIERS) {
		if (merged[tier].length > 0) {
			parts.push(`<${tier}>\n${merged[tier].join("\n\n")}\n</${tier}>`);
		}
	}

	return parts.join("\n\n");
}

export async function loadPrompts(personaName = "default"): Promise<string> {
	const personaFile = join(getPersonasDir(), `${personaName}.md`);
	const personaContent = await readFile(personaFile, "utf-8").catch(
		(err: NodeJS.ErrnoException) => {
			if (err.code === "ENOENT") {
				if (personaName === "default") return DEFAULT_PERSONA;
				throw new Error(`Unknown persona: "${personaName}"`);
			}
			throw err;
		},
	);

	return assemblePrompt(personaContent, [GUARDRAILS]);
}

export async function listPersonas(): Promise<string[]> {
	const personasDir = getPersonasDir();
	const files = await readdir(personasDir).catch(
		(err: NodeJS.ErrnoException) => {
			if (err.code === "ENOENT") return [];
			throw err;
		},
	);
	return files
		.filter((f) => f.endsWith(".md"))
		.map((f) => f.replace(/\.md$/, ""));
}
