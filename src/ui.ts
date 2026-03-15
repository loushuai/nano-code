import chalk from "chalk";
import { highlight } from "cli-highlight";

export function banner(): string {
  return `
${chalk.bold.cyan("nano-code")} ${chalk.dim("v0.1.0")}
${chalk.dim("Minimal AI coding agent powered by AWS Bedrock")}
${chalk.dim("Type your request, or:")}
  ${chalk.yellow("/help")}  — show commands
  ${chalk.yellow("/clear")} — reset conversation
  ${chalk.yellow("/exit")}  — quit
`;
}

export function formatAssistantText(text: string): string {
  // Render markdown-style code blocks with syntax highlighting
  return text.replace(
    /```(\w+)?\n([\s\S]*?)```/g,
    (_match, lang: string | undefined, code: string) => {
      try {
        const highlighted = highlight(code.trimEnd(), {
          language: lang || "plaintext",
          ignoreIllegals: true,
        });
        const border = chalk.dim("│ ");
        const header = lang ? chalk.dim(`┌─ ${lang} `) + chalk.dim("─".repeat(40)) : chalk.dim("┌" + "─".repeat(44));
        const footer = chalk.dim("└" + "─".repeat(44));
        const body = highlighted
          .split("\n")
          .map((line) => border + line)
          .join("\n");
        return `\n${header}\n${body}\n${footer}\n`;
      } catch {
        return `\n${chalk.dim("```" + (lang || ""))}\n${code}${chalk.dim("```")}\n`;
      }
    }
  );
}

export function formatToolUse(toolName: string, input: Record<string, unknown>): string {
  const icon = toolIcons[toolName] ?? ">";
  let summary: string;

  switch (toolName) {
    case "read_file":
      summary = `${input.path}`;
      break;
    case "write_file":
      summary = `${input.path}`;
      break;
    case "edit_file":
      summary = `${input.path}`;
      break;
    case "list_files":
      summary = `${input.pattern}`;
      break;
    case "search_code":
      summary = `"${input.pattern}"${input.path ? ` in ${input.path}` : ""}`;
      break;
    case "run_command":
      summary = `${input.command}`;
      break;
    default:
      summary = JSON.stringify(input);
  }

  return chalk.dim(`  ${icon} ${toolName} `) + chalk.white(summary);
}

const toolIcons: Record<string, string> = {
  read_file: "R",
  write_file: "W",
  edit_file: "E",
  list_files: "L",
  search_code: "S",
  run_command: "$",
};

export function formatToolResult(toolName: string, result: string): string {
  const lines = result.split("\n");
  const preview = lines.length > 8
    ? lines.slice(0, 8).join("\n") + chalk.dim(`\n    ... (${lines.length - 8} more lines)`)
    : result;
  return chalk.dim("    ") + chalk.dim(preview.split("\n").join("\n    "));
}

export function formatError(message: string): string {
  return chalk.red(`Error: ${message}`);
}

export function userPrompt(): string {
  return chalk.bold.green("you > ");
}

export function assistantLabel(): string {
  return chalk.bold.cyan("nano-code > ");
}
