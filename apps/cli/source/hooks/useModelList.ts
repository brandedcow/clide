import { fetchModelList } from "../services/backend.js";
import type { AsyncState } from "../types.js";
import { useAsync } from "./useAsync.js";

export function useModelList(isOpen: boolean): AsyncState<string[]> {
	return useAsync(isOpen ? "model-list" : null, fetchModelList);
}
