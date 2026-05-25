export type AsyncState<T> =
	| { status: "loading" }
	| { status: "success"; data: T }
	| { status: "error"; message: string };

export type ChatMessage = {
	id: string;
	role: "user" | "assistant";
	content: string;
	reasoning?: string;
	reasoningDuration?: number;
};
