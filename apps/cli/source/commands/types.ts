export type ParsedInput =
	| { type: "message"; content: string }
	| { type: "command"; name: string; args: string[] };

export type CommandAction =
	| { type: "clear" }
	| { type: "exit" }
	| { type: "open-model-picker" }
	| { type: "set-model"; model: string }
	| { type: "error"; message: string };

export type CommandDefinition = {
	description: string;
	handler: (args: string[]) => CommandAction;
};
