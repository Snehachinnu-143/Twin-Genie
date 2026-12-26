const express = require("express");
const { randomUUID } = require("crypto");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const {
  StreamableHTTPServerTransport,
} = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { z } = require("zod");
require("dotenv").config();

const app = express();
app.use(express.json());

const PORT = process.env.MCP_PORT || 5001;
const COMMERCE_API = process.env.COMMERCE_API || "http://localhost:5000";

// User-specific bearer tokens, configured in .env.
let userTokens = {};

try {
  userTokens = JSON.parse(process.env.MCP_USER_TOKENS || "{}");
} catch {
  console.error("Invalid MCP_USER_TOKENS JSON in .env");
  process.exit(1);
}

async function commerceRequest(endpoint, options = {}) {
  const response = await fetch(`${COMMERCE_API}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Commerce API request failed");
  }

  return data;
}

function result(data) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function createTwinGenieMCP(userId) {
  const server = new McpServer({
    name: "twin-genie",
    version: "1.0.0",
  });

  // 1. Search dishes
  server.tool(
    "search_dishes",
    "Search food dishes using city, dietary type, budget and spice level.",
    {
      city: z.string().optional(),
      veg_type: z.enum(["veg", "egg", "nonveg"]).optional(),
      max_price: z.number().positive().optional(),
      spice_level: z.number().int().min(1).max(5).optional(),
    },
    async ({ city, veg_type, max_price, spice_level }) => {
      const params = new URLSearchParams();

      if (city) params.set("city", city);
      if (veg_type) params.set("veg_type", veg_type);
      if (max_price) params.set("max_price", String(max_price));
      if (spice_level) params.set("spice_level", String(spice_level));

      const query = params.toString();
      const data = await commerceRequest(
        `/api/dishes${query ? `?${query}` : ""}`
      );

      return result(data);
    }
  );

  // 2. Search restaurants
  server.tool(
    "search_restaurants",
    "Find restaurants, optionally filtered by city.",
    {
      city: z.string().optional(),
    },
    async ({ city }) => {
      const restaurants = await commerceRequest("/api/restaurants");

      const filtered = city
        ? restaurants.filter(
            (r) => r.city.toLowerCase() === city.toLowerCase()
          )
        : restaurants;

      return result(filtered);
    }
  );

  // 3. Get a restaurant menu
  server.tool(
    "get_menu",
    "Get the complete menu for a restaurant using its restaurant ID.",
    {
      restaurant_id: z.string(),
    },
    async ({ restaurant_id }) => {
      const data = await commerceRequest(
        `/api/restaurants/${encodeURIComponent(restaurant_id)}/menu`
      );

      return result(data);
    }
  );

  // 4. Get user's cart
  server.tool(
    "get_cart",
    "View the authenticated user's current shopping cart.",
    {},
    async () => {
      const data = await commerceRequest(
        `/api/cart/${encodeURIComponent(userId)}`
      );

      return result(data);
    }
  );

  // 5. Add a dish to cart
  server.tool(
    "add_to_cart",
    "Add a dish to the authenticated user's cart.",
    {
      dish_id: z.string(),
      quantity: z.number().int().min(1).max(20).default(1),
    },
    async ({ dish_id, quantity }) => {
      const data = await commerceRequest(
        `/api/cart/${encodeURIComponent(userId)}/add`,
        {
          method: "POST",
          body: JSON.stringify({ dish_id, quantity }),
        }
      );

      return result(data);
    }
  );

  // 6. Update cart quantity
  server.tool(
    "update_cart",
    "Change the quantity of an existing cart item.",
    {
      dish_id: z.string(),
      quantity: z.number().int().min(1).max(20),
    },
    async ({ dish_id, quantity }) => {
      const data = await commerceRequest(
        `/api/cart/${encodeURIComponent(userId)}/update`,
        {
          method: "PUT",
          body: JSON.stringify({ dish_id, quantity }),
        }
      );

      return result(data);
    }
  );

  // 7. Remove a dish
  server.tool(
    "remove_from_cart",
    "Remove a dish from the authenticated user's cart.",
    {
      dish_id: z.string(),
    },
    async ({ dish_id }) => {
      const data = await commerceRequest(
        `/api/cart/${encodeURIComponent(userId)}/remove/${encodeURIComponent(dish_id)}`,
        { method: "DELETE" }
      );

      return result(data);
    }
  );

  // 8. Place an order, only after explicit confirmation
  server.tool(
    "place_order",
    "Place the authenticated user's order only after they explicitly confirm the final cart.",
    {
      confirmed: z.boolean(),
    },
    async ({ confirmed }) => {
      if (!confirmed) {
        return result({
          message: "Order not placed. Ask the user to review and explicitly confirm the cart first.",
        });
      }

      const data = await commerceRequest(
        `/api/orders/${encodeURIComponent(userId)}`,
        { method: "POST" }
      );

      return result(data);
    }
  );

  // 9. Check order status
  server.tool(
    "get_order_status",
    "Check the status of an order belonging to the authenticated user.",
    {
      order_id: z.string(),
    },
    async ({ order_id }) => {
      const data = await commerceRequest(
        `/api/orders/${encodeURIComponent(order_id)}`
      );

      if (data.userId !== userId) {
        throw new Error("You are not authorized to view this order.");
      }

      return result(data);
    }
  );

  return server;
}

// Health check
app.get("/", (_req, res) => {
  res.json({
    message: "Twin Genie MCP Server is running!",
    endpoint: "/mcp",
    transport: "Streamable HTTP",
  });
});

// Authenticate each MCP request using its bearer token.
app.post("/mcp", async (req, res) => {
  try {
    const authorization = req.headers.authorization || "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    const userId = Object.keys(userTokens).find(
      (id) => userTokens[id] === token
    );

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized: valid user token required",
      });
    }

    const server = createTwinGenieMCP(userId);

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on("close", () => {
      transport.close().catch(() => {});
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "MCP server error" });
    }
  }
});

app.listen(PORT, () => {
  console.log(`Twin Genie MCP Server running on port ${PORT}`);
  console.log(`MCP endpoint: http://localhost:${PORT}/mcp`);
});