# nano-code

Minimal interactive terminal AI agent for software development, powered by AWS Bedrock.

nano-code gives you a conversational coding assistant that can read, write, search, and edit files in your codebase directly from the terminal. It uses Claude on AWS Bedrock with tool use to autonomously chain actions — read context, make changes, and run commands — all in a single conversation turn.

## Prerequisites

- [Bun](https://bun.sh) runtime
- AWS credentials configured (via `~/.aws/credentials`, environment variables, or SSO)
- Access to Claude models on [AWS Bedrock](https://aws.amazon.com/bedrock/)

## Setup

```bash
bun install
```

## Usage

```bash
# Development (runs TypeScript directly)
bun dev

# Or build and run
bun run build
bun start
```

### Configuration

All configuration is via environment variables:

| Variable | Description | Default |
|---|---|---|
| `AWS_REGION` | AWS region for Bedrock | `us-east-1` |
| `AWS_PROFILE` | AWS credentials profile | SDK default |
| `NANO_CODE_MODEL` | Bedrock model ID | `anthropic.claude-sonnet-4-20250514-v1:0` |

Example:

```bash
AWS_REGION=us-west-2 AWS_PROFILE=my-profile bun dev
```

### Commands

| Command | Description |
|---|---|
| `/help` | Show available commands |
| `/clear` | Reset conversation history |
| `/exit` | Quit nano-code |

### Example Prompts

```
Explain the code in src/index.ts
Find and fix the bug in the login handler
Search for all TODO comments in the codebase
Add input validation to the API routes
Run the tests and fix any failures
```

## Tools

The agent has access to 6 tools it can use autonomously (up to 20 chained calls per turn):

| Tool | Description |
|---|---|
| `read_file` | Read file contents with line numbers |
| `write_file` | Create or overwrite files |
| `edit_file` | Surgical string-replace edits (unique match required) |
| `list_files` | Glob-based file discovery |
| `search_code` | Grep across the codebase |
| `run_command` | Execute shell commands (tests, builds, git, etc.) |

## Project Structure

```
src/
├── index.ts      # Entry point, readline loop, command handling
├── bedrock.ts    # AWS Bedrock Converse API client with agentic tool-use loop
├── tools.ts      # Tool definitions (JSON schema) and implementations
└── ui.ts         # Terminal formatting, syntax highlighting, colors
```

## License

MIT
