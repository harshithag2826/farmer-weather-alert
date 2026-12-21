import "dotenv/config";
import { Buffer } from "node:buffer";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import geminiHandler from "../api/ask-gemini.js";
import weatherHandler from "../api/weather.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 3000);
const host = "0.0.0.0";

const handlers = new Map([
  ["/api/ask-gemini", geminiHandler],
  ["/api/weather", weatherHandler],
]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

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
    setHeader(name, value) {
      response.setHeader(name, value);
      return this;
    },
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

function serveStaticFile(pathname, response) {
  if (!existsSync(distDir)) {
    response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Frontend build not found. Run npm run build first.");
    return;
  }

  const safePath = decodeURIComponent(pathname).replace(/^\/+/, "");
  const candidate = path.resolve(distDir, safePath);
  const isInsideDist = candidate === distDir || candidate.startsWith(distDir + path.sep);

  if (isInsideDist && existsSync(candidate) && statSync(candidate).isFile()) {
    const ext = path.extname(candidate).toLowerCase();
    response.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    response.end(readFileSync(candidate));
    return;
  }

  const indexPath = path.join(distDir, "index.html");
  if (existsSync(indexPath)) {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(readFileSync(indexPath));
    return;
  }

  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("Not found.");
}

async function startServer() {
  let vite = null;
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    vite = await createViteServer({
      root: rootDir,
      server: {
        middlewareMode: true,
        host,
        allowedHosts: true,
      },
      appType: "spa",
    });
  }

  const server = createServer(async (request, response) => {
    let url;
    try {
      url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    } catch {
      response.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ success: false, error: "Invalid request URL." }));
      return;
    }

    const handler = handlers.get(url.pathname);
    if (handler) {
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
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      response.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ success: false, error: "API endpoint not found." }));
      return;
    }

    if (vite) {
      vite.middlewares(request, response, (err) => {
        if (err && !response.headersSent) {
          response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          response.end("Internal server error.");
        }
      });
      return;
    }

    try {
      serveStaticFile(url.pathname, response);
    } catch {
      if (!response.headersSent) {
        response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Bad request.");
      }
    }
  });

  server.listen(port, host, () => {
    console.log(`Server listening on http://${host}:${port}`);
    console.log("Server env check:", {
      hasGeminiApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      hasOpenWeatherApiKey: Boolean(process.env.OPENWEATHER_API_KEY?.trim()),
      nodeEnv: process.env.NODE_ENV || "development",
    });
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
