#!/usr/bin/env node

import readline from "node:readline";
import type { Message } from "@aws-sdk/client-bedrock-runtime";
import ora from "ora";
import chalk from "chalk";
import { createClient, chat, type BedrockConfig } from "./bedrock.js";
import {
  banner,
  formatAssistantText,
  formatToolUse,
  formatToolResult,
  formatError,
  userPrompt,
  assistantLabel,
} from "./ui.js";

// --- Config ---

function loadConfig(): BedrockConfig {
  return {
    region: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1",
    modelId: process.env.NANO_CODE_MODEL ?? "anthropic.claude-sonnet-4-20250514-v1:0",
    profile: process.env.AWS_PROFILE,
  };
}

// --- Main loop ---

async function main() {
  const config = loadConfig();
  const client = createClient(config);
  const messages: Message[] = [];

  console.log(banner());
  console.log(chalk.dim(`  Model:  ${config.modelId}`));
  console.log(chalk.dim(`  Region: ${config.region}`));
  console.log(chalk.dim(`  CWD:    ${process.cwd()}`));
  console.log();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: userPrompt(),
    terminal: true,
  });

  rl.prompt();

  rl.on("line", async (line) => {
    const input = line.trim();
    if (!input) {
      rl.prompt();
      return;
    }

    // Handle commands
    if (input.startsWith("/")) {
      handleCommand(input, messages, rl);
      return;
    }

    // Disable prompt during response
    rl.pause();

    // Add user message
    messages.push({
      role: "user",
      content: [{ text: input }],
    });

    const spinner = ora({ text: "Thinking...", color: "cyan" }).start();
    let firstText = true;

    try {
      for await (const event of chat(client, config.modelId, messages)) {
        switch (event.type) {
          case "text":
            if (firstText) {
              spinner.stop();
              process.stdout.write(assistantLabel());
              firstText = false;
            }
            console.log(formatAssistantText(event.content));
            break;

          case "tool_use":
            spinner.stop();
            console.log(
              formatToolUse(event.toolName!, event.toolInput!)
            );
            spinner.text = `Running ${event.toolName}...`;
            spinner.start();
            break;

          case "tool_result":
            spinner.stop();
            console.log(formatToolResult(event.toolName!, event.content));
            spinner.text = "Thinking...";
            spinner.start();
            break;

          case "error":
            spinner.stop();
            console.log(formatError(event.content));
            break;

          case "done":
            spinner.stop();
            break;
        }
      }
    } catch (err: unknown) {
      spinner.stop();
      console.log(
        formatError(err instanceof Error ? err.message : String(err))
      );
    }

    console.log();
    rl.resume();
    rl.prompt();
  });

  rl.on("close", () => {
    console.log(chalk.dim("\nGoodbye!"));
    process.exit(0);
  });
}

function handleCommand(input: string, messages: Message[], rl: readline.Interface) {
  const cmd = input.toLowerCase();

  switch (cmd) {
    case "/help":
      console.log(`
${chalk.bold("Commands:")}
  ${chalk.yellow("/help")}   — Show this help
  ${chalk.yellow("/clear")}  — Clear conversation history
  ${chalk.yellow("/exit")}   — Quit nano-code

${chalk.bold("Environment variables:")}
  ${chalk.yellow("AWS_REGION")}       — AWS region (default: us-east-1)
  ${chalk.yellow("AWS_PROFILE")}      — AWS profile name
  ${chalk.yellow("NANO_CODE_MODEL")}  — Bedrock model ID (default: anthropic.claude-sonnet-4-20250514-v1:0)

${chalk.bold("Examples:")}
  ${chalk.dim("Explain the code in src/index.ts")}
  ${chalk.dim("Find and fix the bug in the login handler")}
  ${chalk.dim("Search for all TODO comments in the codebase")}
  ${chalk.dim("Add error handling to the API routes")}
`);
      break;

    case "/clear":
      messages.length = 0;
      console.log(chalk.dim("Conversation cleared."));
      break;

    case "/exit":
    case "/quit":
    case "/q":
      console.log(chalk.dim("Goodbye!"));
      process.exit(0);

    default:
      console.log(chalk.dim(`Unknown command: ${input}. Type /help for available commands.`));
  }

  console.log();
  rl.prompt();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
