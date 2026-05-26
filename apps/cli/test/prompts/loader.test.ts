import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_PERSONA, GUARDRAILS } from "../../source/prompts/defaults.js";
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
	it("falls back to bundled default persona when personas dir does not exist", async () => {
		const origXdg = process.env.XDG_CONFIG_HOME;
		process.env.XDG_CONFIG_HOME = "/tmp/clide-no-xdg-config";
		try {
			const result = await loadPrompts();
			expect(result).toContain("helpful");
		} finally {
			if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
			else process.env.XDG_CONFIG_HOME = origXdg;
		}
	});

	it("falls back to bundled default persona when default.md is missing", async () => {
		const dir = await mkdtemp(join(tmpdir(), "clide-"));
		const origXdg = process.env.XDG_CONFIG_HOME;
		process.env.XDG_CONFIG_HOME = dir;
		try {
			const result = await loadPrompts();
			expect(result).toContain("helpful");
		} finally {
			if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
			else process.env.XDG_CONFIG_HOME = origXdg;
		}
	});

	it("throws a friendly error for unknown non-default persona", async () => {
		const origXdg = process.env.XDG_CONFIG_HOME;
		process.env.XDG_CONFIG_HOME = "/tmp/clide-no-xdg-config";
		try {
			await expect(loadPrompts("nonexistent")).rejects.toThrow(
				'Unknown persona: "nonexistent"',
			);
		} finally {
			if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
			else process.env.XDG_CONFIG_HOME = origXdg;
		}
	});

	it("always includes guardrails regardless of persona", async () => {
		const origXdg = process.env.XDG_CONFIG_HOME;
		process.env.XDG_CONFIG_HOME = "/tmp/clide-no-xdg-config";
		try {
			const result = await loadPrompts();
			expect(result).toContain("destructive commands");
		} finally {
			if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
			else process.env.XDG_CONFIG_HOME = origXdg;
		}
	});

	it("loads user persona file when present", async () => {
		const dir = await mkdtemp(join(tmpdir(), "clide-"));
		const personasDir = join(dir, "clide", "prompts", "personas");
		const { mkdir } = await import("node:fs/promises");
		await mkdir(personasDir, { recursive: true });
		await writeFile(
			join(personasDir, "custom.md"),
			"<instructions>\nCustom persona.\n</instructions>",
		);
		const origXdg = process.env.XDG_CONFIG_HOME;
		process.env.XDG_CONFIG_HOME = dir;
		try {
			const result = await loadPrompts("custom");
			expect(result).toContain("Custom persona.");
			expect(result).toContain("destructive commands");
		} finally {
			if (origXdg === undefined) delete process.env.XDG_CONFIG_HOME;
			else process.env.XDG_CONFIG_HOME = origXdg;
		}
	});

	it("exports DEFAULT_PERSONA and GUARDRAILS constants", () => {
		expect(DEFAULT_PERSONA).toContain("helpful");
		expect(GUARDRAILS).toContain("destructive commands");
	});
});
