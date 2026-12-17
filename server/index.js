import "dotenv/config";
import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import process from "node:process";
import geminiHandler from "../api/ask-gemini.js";
import weatherHandler from "../api/weather.js";

const port = Number(process.env.API_PORT || 3002);
const handlers = new Map([
  ["/api/ask-gemini", geminiHandler],
  ["/api/weather", weatherHandler],
]);

async function readJsonBody(request) {
  const chunks = [];
  let length = 0;

  for await (const chunk of request) {
    length += chunk.length;
    if (length > 32_000) {
      const error = new Error("Request body is too large.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.status = 400;
    throw error;
  }
}

function createResponse(response) {
  return {
    status(statusCode) {
      response.statusCode = statusCode;
      return this;
    },
    json(payload) {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.end(JSON.stringify(payload));
      return this;
    },
    end(payload) {
      response.end(payload);
      return this;
    },
  };
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const handler = handlers.get(url.pathname);

  if (!handler) {
    response.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ success: false, error: "API endpoint not found." }));
    return;
  }

  try {
    const body = request.method === "POST" ? await readJsonBody(request) : {};
    const req = {
      method: request.method,
      body,
      query: Object.fromEntries(url.searchParams),
      headers: request.headers,
    };
    await handler(req, createResponse(response));
  } catch (error) {
    const status = error.status || 500;
    console.error("API request failed:", url.pathname, status);
    if (!response.headersSent) {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({
        success: false,
        error: error.message || "The API request could not be completed.",
      }));
    }
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`API server listening on port ${port}`);
});
