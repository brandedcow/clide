import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const TIERS = ["instructions", "rules", "constraints"] as const;
type Tier = (typeof TIERS)[number];

function getPromptsDir(): string {
	if (process.env.CLIDE_PROMPTS_DIR) return process.env.CLIDE_PROMPTS_DIR;
	const xdgBase = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
	return join(xdgBase, "clide", "prompts");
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
	const PROMPTS_DIR = getPromptsDir();
	const coreDir = join(PROMPTS_DIR, "core");
	const coreFiles = await readdir(coreDir)
		.then((files) => files.filter((f) => f.endsWith(".md")).sort())
		.catch((err: NodeJS.ErrnoException) => {
			if (err.code === "ENOENT")
				throw new Error(`Prompts core directory not found: "${coreDir}"`);
			throw err;
		});
	const coreContents = await Promise.all(
		coreFiles.map((f) => readFile(join(coreDir, f), "utf-8")),
	);

	const personaContent = await readFile(
		join(PROMPTS_DIR, "personas", `${personaName}.md`),
		"utf-8",
	).catch((err: NodeJS.ErrnoException) => {
		if (err.code === "ENOENT")
			throw new Error(`Unknown persona: "${personaName}"`);
		throw err;
	});

	return assemblePrompt(personaContent, coreContents);
}

export async function listPersonas(): Promise<string[]> {
	const PROMPTS_DIR = getPromptsDir();
	const personasDir = join(PROMPTS_DIR, "personas");
	const files = await readdir(personasDir);
	return files
		.filter((f) => f.endsWith(".md"))
		.map((f) => f.replace(/\.md$/, ""));
}
