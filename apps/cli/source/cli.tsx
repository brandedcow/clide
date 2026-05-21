#!/usr/bin/env node
import { render } from "ink";
import App from "./ChatApp.js";
import ErrorBoundary from "./errors/ErrorBoundary.js";
import { handleFatalError } from "./errors/handler.js";

process.on("uncaughtException", handleFatalError);
process.on("unhandledRejection", handleFatalError);

render(
	<ErrorBoundary>
		<App />
	</ErrorBoundary>,
);
