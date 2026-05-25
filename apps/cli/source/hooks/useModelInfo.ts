import type { components } from "@clide/schema";
import { fetchModelInfo } from "../services/backend.js";
import type { AsyncState } from "../types.js";
import { useAsync } from "./useAsync.js";

type ModelInfo = components["schemas"]["OllamaModelInfo"];

export function useModelInfo(model: string): AsyncState<ModelInfo | null> {
	return useAsync(`model-info:${model}`, () => fetchModelInfo(model));
}
