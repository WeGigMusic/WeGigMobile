import type { Express } from "express";
import { createServer, type Server } from "http";

const EXTERNAL_API_BASE = "https://157e620b-d8fb-4a4a-a43f-a24b82c1bdc4-00-sokvlfjo4sjl.spock.replit.dev";

async function parseResponseSafely(response: Response) {
  const contentType = response.headers.get("content-type");
  
  if (contentType && contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch (error) {
      console.error("Failed to parse JSON response:", error);
      return null;
    }
  }
  
  const text = await response.text();
  console.log("Non-JSON response received:", text.substring(0, 200));
  return null;
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/gigs", async (req, res) => {
    try {
      const response = await fetch(`${EXTERNAL_API_BASE}/gigs`);
      
      if (!response.ok) {
        const data = await parseResponseSafely(response);
        return res.status(response.status).json({
          message: data?.message || `External API error: ${response.statusText}`,
        });
      }

      const data = await parseResponseSafely(response);
      if (data === null) {
        return res.status(500).json({
          message: "External API returned invalid response format",
        });
      }
      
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

      if (!response.ok) {
        const data = await parseResponseSafely(response);
        return res.status(response.status).json({
          message: data?.message || `External API error: ${response.statusText}`,
        });
      }

      const data = await parseResponseSafely(response);
      if (data === null) {
        return res.status(500).json({
          message: "External API returned invalid response format",
        });
      }

      res.status(201).json(data);
    } catch (error) {
      console.error("Error creating gig:", error);
      res.status(500).json({
        message: "Failed to create gig. The external API may be unavailable.",
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
