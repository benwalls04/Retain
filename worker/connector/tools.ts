import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { loadTags } from "../store/tags.ts";

const text = (content: string) => ({ content: [{ type: "text" as const, text: content }] });

function serverFor(env: Env): McpServer {
  const server = new McpServer(
    { name: "retain", title: "Retain", version: "1.0.0" },
    // The tools only change with a deploy. Saying so stops Claude holding a request open for news.
    { capabilities: { tools: { listChanged: false } } },
  );

  server.registerTool(
    "list_tags",
    {
      title: "List tags",
      description:
        "List every tag in Retain, the user's flashcard app. Tags are nested, and each one is given by its full path, such as cs/databases/indexing.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const tags = await loadTags(env.DB);
      return text(tags.length > 0 ? tags.join("\n") : "There are no tags yet.");
    },
  );

  return server;
}

/** Answers one request from a connected Claude. Nothing is kept between requests. */
export const answerClaude = (request: Request, env: Env): Promise<Response> =>
  createMcpHandler(() => serverFor(env)).fetch(request);
