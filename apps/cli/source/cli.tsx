#!/usr/bin/env node
import { handleFatalError } from "./errors/handler.js";
import { start } from "./startup.js";

process.on("uncaughtException", handleFatalError);
process.on("unhandledRejection", handleFatalError);

start(process.argv.slice(2));
