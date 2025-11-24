import type { Express } from "express";
import { createServer, type Server } from "http";

const EXTERNAL_API_BASE = "https://157e620b-d8fb-4a4a-a43f-a24b82c1bdc4-00-sokvlfjo4sjl.spock.replit.dev";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/gigs", async (req, res) => {
    try {
      const response = await fetch(`${EXTERNAL_API_BASE}/gigs`);
      
      if (!response.ok) {
        return res.status(response.status).json({
          message: `External API error: ${response.statusText}`,
        });
      }

      const data = await response.json();
      res.json(data);
    } catch (error) {
      console.error("Error fetching gigs:", error);
      res.status(500).json({
        message: "Failed to fetch gigs from external API",
      });
    }
  });

  app.post("/api/gigs", async (req, res) => {
    try {
      const response = await fetch(`${EXTERNAL_API_BASE}/gigs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(req.body),
      });

      const data = await response.json();

      if (!response.ok) {
        return res.status(response.status).json(data);
      }

      res.status(201).json(data);
    } catch (error) {
      console.error("Error creating gig:", error);
      res.status(500).json({
        message: "Failed to create gig",
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
