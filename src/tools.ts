import fs from "node:fs/promises";
import path from "node:path";
import { execSync } from "node:child_process";
import { glob } from "glob";
import type { Tool } from "@aws-sdk/client-bedrock-runtime";

export const toolDefinitions: Tool[] = [
  {
    toolSpec: {
      name: "read_file",
      description:
        "Read the contents of a file. Use this to understand code, inspect files, and gather context before making changes.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Absolute or relative path to the file to read",
            },
          },
          required: ["path"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "write_file",
      description:
        "Write content to a file. Creates the file if it does not exist, or overwrites it if it does. Use this to create new files or completely rewrite existing ones.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Path to the file to write",
            },
            content: {
              type: "string",
              description: "The full content to write to the file",
            },
          },
          required: ["path", "content"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "edit_file",
      description:
        "Make a targeted edit to a file by replacing an exact string match with new content. Use this for surgical edits like fixing bugs or modifying specific code sections.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Path to the file to edit",
            },
            old_string: {
              type: "string",
              description: "The exact string to find and replace (must be unique in the file)",
            },
            new_string: {
              type: "string",
              description: "The replacement string",
            },
          },
          required: ["path", "old_string", "new_string"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "list_files",
      description:
        "List files matching a glob pattern. Use this to discover project structure and find relevant files.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            pattern: {
              type: "string",
              description:
                'Glob pattern (e.g. "**/*.ts", "src/**/*.js", "*.json")',
            },
            cwd: {
              type: "string",
              description: "Working directory for the search (default: current directory)",
            },
          },
          required: ["pattern"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "search_code",
      description:
        "Search for a text pattern across files using grep. Returns matching lines with file paths and line numbers.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            pattern: {
              type: "string",
              description: "The text or regex pattern to search for",
            },
            path: {
              type: "string",
              description: "Directory or file to search in (default: current directory)",
            },
            include: {
              type: "string",
              description: 'File glob to include (e.g. "*.ts")',
            },
          },
          required: ["pattern"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "run_command",
      description:
        "Execute a shell command and return its output. Use this for running tests, build commands, git operations, etc.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            command: {
              type: "string",
              description: "The shell command to execute",
            },
          },
          required: ["command"],
        },
      },
    },
  },
];

const cwd = process.cwd();

function resolvePath(p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(cwd, p);
}

export async function executeTool(
  name: string,
  input: Record<string, unknown>
): Promise<string> {
  switch (name) {
    case "read_file": {
      const filePath = resolvePath(input.path as string);
      const content = await fs.readFile(filePath, "utf-8");
      const lines = content.split("\n");
      return lines.map((line, i) => `${String(i + 1).padStart(4)} | ${line}`).join("\n");
    }

    case "write_file": {
      const filePath = resolvePath(input.path as string);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, input.content as string, "utf-8");
      return `File written: ${filePath}`;
    }

    case "edit_file": {
      const filePath = resolvePath(input.path as string);
      const content = await fs.readFile(filePath, "utf-8");
      const oldStr = input.old_string as string;
      const newStr = input.new_string as string;
      const count = content.split(oldStr).length - 1;
      if (count === 0) {
        throw new Error(`String not found in ${filePath}`);
      }
      if (count > 1) {
        throw new Error(
          `String found ${count} times in ${filePath} — must be unique. Provide more context.`
        );
      }
      const updated = content.replace(oldStr, newStr);
      await fs.writeFile(filePath, updated, "utf-8");
      return `File edited: ${filePath}`;
    }

    case "list_files": {
      const pattern = input.pattern as string;
      const searchCwd = input.cwd ? resolvePath(input.cwd as string) : cwd;
      const files = await glob(pattern, {
        cwd: searchCwd,
        nodir: true,
        ignore: ["**/node_modules/**", "**/.git/**", "**/dist/**"],
      });
      if (files.length === 0) return "No files found matching the pattern.";
      return files.sort().join("\n");
    }

    case "search_code": {
      const pattern = input.pattern as string;
      const searchPath = input.path ? resolvePath(input.path as string) : cwd;
      const includeFlag = input.include ? `--include='${input.include}'` : "";
      try {
        const result = execSync(
          `grep -rn ${includeFlag} -- ${JSON.stringify(pattern)} ${JSON.stringify(searchPath)}`,
          { encoding: "utf-8", maxBuffer: 1024 * 1024, timeout: 10000 }
        );
        const lines = result.trim().split("\n");
        if (lines.length > 100) {
          return lines.slice(0, 100).join("\n") + `\n... (${lines.length - 100} more matches)`;
        }
        return result.trim() || "No matches found.";
      } catch {
        return "No matches found.";
      }
    }

    case "run_command": {
      const command = input.command as string;
      try {
        const result = execSync(command, {
          encoding: "utf-8",
          cwd,
          maxBuffer: 1024 * 1024 * 5,
          timeout: 30000,
        });
        return result.trim() || "(no output)";
      } catch (err: unknown) {
        const e = err as { stdout?: string; stderr?: string; status?: number };
        return `Exit code: ${e.status ?? 1}\nstdout: ${e.stdout?.trim() ?? ""}\nstderr: ${e.stderr?.trim() ?? ""}`;
      }
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
