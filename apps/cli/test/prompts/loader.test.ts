import { describe, expect, it } from "vitest";
import { assemblePrompt, loadPrompts } from "../../source/prompts/loader.js";

describe("assemblePrompt", () => {
	it("assembles tiers in order: instructions → rules → constraints", () => {
		const persona = "<instructions>\nYou are helpful.\n</instructions>";
		const core =
			"<rules>\n- Be concise.\n</rules>\n\n<constraints>\n- No secrets.\n</constraints>";

		const result = assemblePrompt(persona, [core]);

		const instructionsPos = result.indexOf("<instructions>");
		const rulesPos = result.indexOf("<rules>");
		const constraintsPos = result.indexOf("<constraints>");

		expect(instructionsPos).toBeLessThan(rulesPos);
		expect(rulesPos).toBeLessThan(constraintsPos);
	});

	it("merges same tiers from multiple files under one block", () => {
		const persona = "<rules>\n- Persona rule.\n</rules>";
		const core = "<rules>\n- Core rule.\n</rules>";

		const result = assemblePrompt(persona, [core]);

		const rulesContent = result.match(/<rules>([\s\S]*?)<\/rules>/)?.[1] ?? "";
		expect(rulesContent).toContain("Persona rule.");
		expect(rulesContent).toContain("Core rule.");
		expect((result.match(/<rules>/g) ?? []).length).toBe(1);
	});

	it("omits tiers with no content", () => {
		const persona = "<instructions>\nYou are helpful.\n</instructions>";
		const result = assemblePrompt(persona, []);
		expect(result).not.toContain("<rules>");
		expect(result).not.toContain("<constraints>");
	});

	it("returns empty string when no content in any tier", () => {
		const result = assemblePrompt("", []);
		expect(result).toBe("");
	});

	it("merges duplicate tier blocks within the same file", () => {
		const persona =
			"<rules>\n- Rule one.\n</rules>\n\n<rules>\n- Rule two.\n</rules>";
		const result = assemblePrompt(persona, []);
		const rulesContent = result.match(/<rules>([\s\S]*?)<\/rules>/)?.[1] ?? "";
		expect(rulesContent).toContain("Rule one.");
		expect(rulesContent).toContain("Rule two.");
		expect((result.match(/<rules>/g) ?? []).length).toBe(1);
	});
});

describe("loadPrompts", () => {
	it("throws a friendly error when core dir is missing", async () => {
		const original = process.env.CLIDE_PROMPTS_DIR;
		process.env.CLIDE_PROMPTS_DIR = "/tmp/clide-nonexistent-prompts";
		try {
			await expect(loadPrompts()).rejects.toThrow(
				'Prompts core directory not found: "/tmp/clide-nonexistent-prompts/core"',
			);
		} finally {
			if (original === undefined) delete process.env.CLIDE_PROMPTS_DIR;
			else process.env.CLIDE_PROMPTS_DIR = original;
		}
	});

	it("throws a friendly error when XDG prompts dir does not exist", async () => {
		const origClide = process.env.CLIDE_PROMPTS_DIR;
		const origXdg = process.env.XDG_CONFIG_HOME;
		process.env.CLIDE_PROMPTS_DIR = "";
		process.env.XDG_CONFIG_HOME = "/tmp/clide-no-xdg-config";
		try {
			await expect(loadPrompts()).rejects.toThrow(
				"Prompts core directory not found:",
			);
		} finally {
			if (origClide === undefined) delete process.env.CLIDE_PROMPTS_DIR;
			else process.env.CLIDE_PROMPTS_DIR = origClide;
			if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
			else process.env.XDG_CONFIG_HOME = origXdg;
		}
	});
});
