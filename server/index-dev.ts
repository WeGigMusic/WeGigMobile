import fs from "node:fs";
import path from "node:path";
import { type Server } from "node:http";

import { nanoid } from "nanoid";
import { type Express } from "express";
import { createServer as createViteServer, createLogger } from "vite";

import viteConfig from "../vite.config";
import runApp from "./app";

function listenWithFallback(
  server: Server,
  startPort: number,
): Promise<number> {
  return new Promise((resolve, reject) => {
    let port = startPort;

    const tryListen = () => {
      const onError = (err: any) => {
        server.removeListener("listening", onListening);

        if (err?.code === "EADDRINUSE") {
          console.warn(`[express] port ${port} in use, trying ${port + 1}...`);
          port += 1;
          setTimeout(tryListen, 50);
          return;
        }

        reject(err);
      };

      const onListening = () => {
        server.removeListener("error", onError);
        resolve(port);
      };

      server.once("error", onError);
      server.once("listening", onListening);

      // NOTE: do NOT call listen twice without closing; this retries only after EADDRINUSE
      server.listen(port, "0.0.0.0");
    };

    tryListen();
  });
}

export async function setupVite(app: Express, server: Server) {
  // Bind the server with a fallback port so dev never crashes on EADDRINUSE
  const startPort = Number(process.env.PORT ?? 5000);
  const boundPort = await listenWithFallback(server, startPort);

  // Ensure the rest of the app (and any code reading PORT) sees the bound port
  process.env.PORT = String(boundPort);

  console.log(`[express] serving on port ${boundPort}`);

  const viteLogger = createLogger();
  const serverOptions = {
    middlewareMode: true,
    // attach HMR websocket to the same HTTP server we just bound
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);

  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );

      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

(async () => {
  await runApp(setupVite);
})();
