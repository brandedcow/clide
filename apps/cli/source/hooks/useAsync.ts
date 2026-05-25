import useSWR from "swr";
import type { AsyncState } from "../types.js";

const SWR_OPTIONS = {
	revalidateOnFocus: false,
	revalidateOnReconnect: false,
} as const;

export function useAsync<T>(
	key: string | null,
	fetcher: () => Promise<T>,
): AsyncState<T> {
	const { data, error, isLoading } = useSWR(key, fetcher, SWR_OPTIONS);
	if (key === null) return { status: "idle" };
	if (isLoading) return { status: "loading" };
	if (error)
		return {
			status: "error",
			message: error instanceof Error ? error.message : String(error),
		};
	if (data === undefined) return { status: "loading" };
	return { status: "success", data };
}
