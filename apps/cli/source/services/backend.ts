import type { components } from "@clide/schema";

type ModelInfo = components["schemas"]["OllamaModelInfo"];

// biome-ignore lint/complexity/useLiteralKeys: must use index signature access for process.env in this TypeScript config
const BACKEND_BASE_URL = process.env["BACKEND_URL"] ?? "http://localhost:8000";
const FETCH_TIMEOUT_MS = 2000;

export async function fetchModelInfo(model: string): Promise<ModelInfo | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(
			`${BACKEND_BASE_URL}/models/${encodeURIComponent(model)}`,
			{ signal: controller.signal },
		);
		if (!response.ok) return null;
		return (await response.json()) as ModelInfo;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}
