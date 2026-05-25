import { useEffect, useState } from "react";
import { fetchModelList } from "../services/backend.js";

export function useModelList(isOpen: boolean) {
	const [modelList, setModelList] = useState<string[]>([]);
	const [modelListLoading, setModelListLoading] = useState(false);

	useEffect(() => {
		if (!isOpen) return;
		let cancelled = false;
		setModelList([]);
		setModelListLoading(true);
		void fetchModelList().then((list) => {
			if (!cancelled) {
				setModelList(list);
				setModelListLoading(false);
			}
		});
		return () => {
			cancelled = true;
		};
	}, [isOpen]);

	return { modelList, modelListLoading };
}
