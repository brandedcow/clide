import { render } from "ink";
import App from "./ChatApp.js";
import ErrorBoundary from "./errors/ErrorBoundary.js";
import { handleFatalError } from "./errors/handler.js";
import { loadPrompts } from "./prompts/loader.js";

function parsePersona(argv: string[]): string {
	const idx = argv.indexOf("--persona");
	const next = argv[idx + 1];
	if (idx !== -1 && next) return next;
	return "default";
}

export async function start(argv: string[]): Promise<void> {
	const personaName = parsePersona(argv);
	const systemPrompt = await loadPrompts(personaName).catch(handleFatalError);

	render(
		<ErrorBoundary>
			<App systemPrompt={systemPrompt} />
		</ErrorBoundary>,
	);
}
