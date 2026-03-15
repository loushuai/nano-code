import {
  BedrockRuntimeClient,
  ConverseCommand,
  type Message,
  type ContentBlock,
  type ToolResultBlock,
  type SystemContentBlock,
} from "@aws-sdk/client-bedrock-runtime";
import { toolDefinitions, executeTool } from "./tools.js";

export interface BedrockConfig {
  region: string;
  modelId: string;
  profile?: string;
}

export interface ConversationEvent {
  type: "text" | "tool_use" | "tool_result" | "error" | "done";
  content: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
}

const SYSTEM_PROMPT: SystemContentBlock[] = [
  {
    text: `You are nano-code, an expert software development AI assistant running in the user's terminal.
You have direct access to the user's codebase through tools. You can read, write, edit, search files and run commands.

## Capabilities
- **Explain code**: Read files and provide clear explanations of how code works.
- **Fix bugs**: Identify and fix bugs by reading code, understanding the issue, and making targeted edits.
- **Write code**: Create new files or modify existing ones to implement features.
- **Search codebase**: Find relevant files and code patterns across the project.
- **Run commands**: Execute shell commands for building, testing, and other tasks.

## Guidelines
- Always read relevant files before making changes.
- Use edit_file for targeted changes (preferred) or write_file for full rewrites.
- Explain what you're doing and why.
- When fixing bugs, first understand the root cause before applying a fix.
- Keep responses concise and focused.
- Use list_files and search_code to explore unfamiliar codebases.`,
  },
];

export function createClient(config: BedrockConfig): BedrockRuntimeClient {
  return new BedrockRuntimeClient({
    region: config.region,
    ...(config.profile && {
      credentials: undefined, // Let SDK resolve from profile
    }),
  });
}

export async function* chat(
  client: BedrockRuntimeClient,
  modelId: string,
  messages: Message[]
): AsyncGenerator<ConversationEvent> {
  const maxToolRounds = 20;

  for (let round = 0; round < maxToolRounds; round++) {
    let response;
    try {
      response = await client.send(
        new ConverseCommand({
          modelId,
          system: SYSTEM_PROMPT,
          messages,
          toolConfig: { tools: toolDefinitions },
          inferenceConfig: { maxTokens: 8192 },
        })
      );
    } catch (err: unknown) {
      yield {
        type: "error",
        content: `Bedrock API error: ${err instanceof Error ? err.message : String(err)}`,
      };
      return;
    }

    const output = response.output;
    if (!output?.message) {
      yield { type: "error", content: "No response from model" };
      return;
    }

    const assistantMessage = output.message;
    messages.push(assistantMessage);

    const contentBlocks = assistantMessage.content ?? [];
    const toolUseBlocks: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

    for (const block of contentBlocks) {
      if ("text" in block && block.text) {
        yield { type: "text", content: block.text };
      }
      if ("toolUse" in block && block.toolUse) {
        const tu = block.toolUse;
        toolUseBlocks.push({
          id: tu.toolUseId!,
          name: tu.name!,
          input: tu.input as Record<string, unknown>,
        });
      }
    }

    if (toolUseBlocks.length === 0 || response.stopReason !== "tool_use") {
      yield { type: "done", content: "" };
      return;
    }

    // Execute tools and collect results
    const toolResults: ContentBlock[] = [];
    for (const tool of toolUseBlocks) {
      yield {
        type: "tool_use",
        content: `Using tool: ${tool.name}`,
        toolName: tool.name,
        toolInput: tool.input,
      };

      let result: string;
      try {
        result = await executeTool(tool.name, tool.input);
      } catch (err: unknown) {
        result = `Error: ${err instanceof Error ? err.message : String(err)}`;
      }

      const truncated =
        result.length > 30000
          ? result.slice(0, 30000) + "\n... (truncated)"
          : result;

      yield {
        type: "tool_result",
        content: truncated,
        toolName: tool.name,
      };

      const toolResult: ToolResultBlock = {
        toolUseId: tool.id,
        content: [{ text: truncated }],
      };
      toolResults.push({ toolResult } as ContentBlock);
    }

    messages.push({ role: "user", content: toolResults });
  }

  yield { type: "error", content: "Reached maximum tool use rounds." };
}
