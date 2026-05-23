import type { components } from "@clide/schema";
import { useEffect, useState } from "react";
import { fetchModelInfo } from "../services/backend.js";
import type { AsyncState } from "../types.js";

type ModelInfo = components["schemas"]["OllamaModelInfo"];

export function useModelInfo(model: string): AsyncState<ModelInfo | null> {
	const [state, setState] = useState<AsyncState<ModelInfo | null>>({
		status: "loading",
	});

	useEffect(() => {
		let cancelled = false;
		fetchModelInfo(model)
			.then((data) => {
				if (!cancelled) setState({ status: "success", data });
			})
			.catch(() => {
				if (!cancelled)
					setState({ status: "error", message: "Backend unavailable" });
			});
		return () => {
			cancelled = true;
		};
	}, [model]);

	return state;
}
