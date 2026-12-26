
const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const Groq = require("groq-sdk");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StreamableHTTPClientTransport,
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const groq = process.env.GROQ_API_KEY
  ? new Groq({ apiKey: process.env.GROQ_API_KEY })
  : null;

const GROQ_MODEL = "openai/gpt-oss-20b";
const DEFAULT_MAX_PRICE = 300;
const DEFAULT_USER_ID = "test-user";

// --------------------------------------------------
// MCP AUTHENTICATION
// --------------------------------------------------

let mcpUserTokens = {};

try {
  mcpUserTokens = JSON.parse(process.env.MCP_USER_TOKENS || "{}");
} catch (error) {
  console.warn("MCP_USER_TOKENS is invalid. MCP disabled.");
}

async function connectToMCP(userId) {
  const token = mcpUserTokens[userId];

  if (!token || !process.env.MCP_SERVER_URL) {
    throw new Error("MCP authentication is unavailable.");
  }

  const client = new Client({
    name: "twin-genie-commerce-api",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(process.env.MCP_SERVER_URL),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  );

  await client.connect(transport);
  return client;
}

// --------------------------------------------------
// DATASET
// --------------------------------------------------

const dataPath = path.join(__dirname, "../data/twiggy_genie_v1");

const restaurants = require(path.join(dataPath, "restaurants.json"));
const dishes = require(path.join(dataPath, "dishes.json"));
const intents = require(path.join(dataPath, "intents.json"));

// --------------------------------------------------
// TEMPORARY STORAGE
// --------------------------------------------------

const carts = new Map();
const orders = new Map();
const allergyProfiles = new Map();

console.log(`Loaded ${restaurants.length} restaurants`);
console.log(`Loaded ${dishes.length} dishes`);
console.log(`Loaded ${intents.length} test intents`);

// --------------------------------------------------
// ALLERGY GUARDIAN
// --------------------------------------------------

const ALLERGEN_ALIASES = {
  peanut: ["peanut", "groundnut", "arachis", "peanut oil"],

  "tree nut": [
    "tree nut", "almond", "cashew", "walnut", "pistachio",
    "pecan", "hazelnut", "macadamia", "brazil nut", "pine nut",
  ],

  almond: ["almond"],
  cashew: ["cashew"],
  walnut: ["walnut"],
  pistachio: ["pistachio"],
  hazelnut: ["hazelnut", "filbert"],
  pecan: ["pecan"],
  macadamia: ["macadamia"],
  "brazil nut": ["brazil nut"],
  "pine nut": ["pine nut", "pignoli"],

  dairy: [
    "dairy", "milk", "cheese", "butter", "cream", "ghee",
    "whey", "casein", "curd", "yogurt", "yoghurt", "paneer",
  ],

  milk: [
    "milk", "dairy", "lactose", "casein", "whey",
    "milk powder", "paneer", "cheese", "butter", "cream",
    "ghee", "curd", "yogurt", "yoghurt",
  ],

  cheese: ["cheese", "milk"],
  butter: ["butter", "milk"],
  cream: ["cream", "milk"],
  ghee: ["ghee", "milk"],
  curd: ["curd", "yogurt", "yoghurt", "milk"],
  yogurt: ["yogurt", "yoghurt", "curd", "milk"],
  yoghurt: ["yogurt", "yoghurt", "curd", "milk"],
  paneer: ["paneer", "milk"],
  whey: ["whey", "milk"],
  casein: ["casein", "milk"],

  egg: ["egg", "eggs", "albumin", "ovalbumin", "mayonnaise"],

  soy: ["soy", "soya", "soybean", "tofu", "edamame", "soy sauce"],
  soya: ["soy", "soya", "soybean", "tofu", "edamame"],
  soybean: ["soybean", "soy", "soya"],
  tofu: ["tofu", "soy", "soya"],

  wheat: [
    "wheat", "gluten", "maida", "semolina",
    "suji", "rava", "atta", "durum",
  ],

  gluten: ["gluten", "wheat", "barley", "rye", "malt", "seitan"],
  barley: ["barley", "malt", "gluten"],
  rye: ["rye", "gluten"],
  oats: ["oats"],
  semolina: ["semolina", "suji", "rava", "wheat"],
  maida: ["maida", "wheat"],
  malt: ["malt", "barley", "gluten"],

  shellfish: [
    "shellfish", "prawn", "shrimp", "crab", "lobster",
    "oyster", "mussel", "clam",
  ],

  prawn: ["prawn", "shrimp"],
  shrimp: ["shrimp", "prawn"],
  crab: ["crab"],
  lobster: ["lobster"],
  oyster: ["oyster"],
  mussel: ["mussel"],
  clam: ["clam"],
  squid: ["squid", "calamari"],

  fish: [
    "fish", "fish sauce", "anchovy", "sardine",
    "tuna", "salmon", "cod", "mackerel",
  ],

  sesame: ["sesame", "til", "tahini", "sesame oil"],
  mustard: ["mustard", "mustard seed"],
  "sunflower seed": ["sunflower seed", "sunflower oil"],
  "poppy seed": ["poppy seed", "khus khus"],
  "chia seed": ["chia seed"],
  flaxseed: ["flaxseed", "linseed"],

  coriander: ["coriander", "cilantro", "dhania"],
  cumin: ["cumin", "jeera"],
  chilli: ["chilli", "chili"],
  "black pepper": ["black pepper"],

  celery: ["celery"],
  corn: ["corn", "maize", "corn flour", "corn starch"],
  tomato: ["tomato"],
  potato: ["potato"],
  onion: ["onion"],
  garlic: ["garlic"],
  mushroom: ["mushroom"],
  peas: ["peas", "pea protein"],
  chickpea: ["chickpea", "chana", "gram", "besan"],
  lentil: ["lentil", "dal", "dhal"],
  bean: ["bean", "kidney bean", "black bean"],

  kiwi: ["kiwi"],
  banana: ["banana"],
  avocado: ["avocado"],
  strawberry: ["strawberry"],
  mango: ["mango"],
  pineapple: ["pineapple"],
  apple: ["apple"],
  orange: ["orange"],
  grape: ["grape"],
  papaya: ["papaya"],

  coconut: ["coconut", "copra", "coconut milk"],
  lupin: ["lupin", "lupine"],
  sulphites: ["sulphite", "sulfite", "sulphur dioxide"],
  sulfites: ["sulphite", "sulfite", "sulphur dioxide"],
  yeast: ["yeast"],
  cocoa: ["cocoa"],
  chocolate: ["chocolate", "cocoa"],
  honey: ["honey"],
  gelatin: ["gelatin", "gelatine"],
};

function normalizeAllergen(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[_-]/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsIngredient(text, term) {
  const source = normalizeAllergen(text);
  const target = normalizeAllergen(term);

  if (!source || !target) return false;

  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return new RegExp(`(^| )${escaped}( |$)`, "i").test(source);
}

function getAllergyProfile(userId) {
  return allergyProfiles.get(userId) || {
    allergens: [],
    severity: "moderate",
    avoidTraceAmounts: true,
  };
}

function getDishAllergens(dish) {
  const values = [];

  if (Array.isArray(dish?.allergens)) {
    values.push(...dish.allergens);
  }

  if (typeof dish?.allergens === "string") {
    values.push(...dish.allergens.split(/[,;|]/));
  }

  if (Array.isArray(dish?.ingredients)) {
    values.push(...dish.ingredients);
  } else if (typeof dish?.ingredients === "string") {
    values.push(...dish.ingredients.split(/[,;|]/));
  }

  return values
    .map((item) => {
      if (typeof item === "string") {
        return normalizeAllergen(item);
      }

      return normalizeAllergen(
        item?.name ||
        item?.type ||
        item?.allergen ||
        item?.ingredient
      );
    })
    .filter(Boolean);
}

// --------------------------------------------------
// CHECK SELECTED ALLERGIES
// --------------------------------------------------

function getAllergyStatus(dish, profile) {
  const userAllergens = (profile?.allergens || [])
    .map(normalizeAllergen)
    .filter(Boolean);

  if (userAllergens.length === 0) {
    return {
      status: "Not configured",
      conflicts: [],
      message: "No allergies selected.",
    };
  }

  const dishIngredients = getDishAllergens(dish);
  const conflicts = [];

  for (const selectedAllergen of userAllergens) {
    const relatedTerms =
      ALLERGEN_ALIASES[selectedAllergen] || [selectedAllergen];

    const matched = dishIngredients.some((ingredient) =>
      relatedTerms.some((term) =>
        containsIngredient(ingredient, term)
      )
    );

    if (matched) {
      conflicts.push(selectedAllergen);
    }
  }

  if (conflicts.length > 0) {
    return {
      status: "Conflict",
      conflicts,
      message:
        `This dish contains an ingredient matching your selected allergy: ${conflicts.join(", ")}.`,
    };
  }

  return {
    status: "Unverified",
    conflicts: [],
    message:
      "No selected allergen was found in the available data. Ingredient completeness and kitchen cross-contact have not been confirmed.",
  };
}

// --------------------------------------------------
// CART ALLERGY CHECK
// --------------------------------------------------

// A matching allergen requires explicit frontend confirmation.
// The backend does not automatically block a confirmed item.

function checkAllergyForCart(dish, profile, allergyConfirmed = false) {
  const selectedAllergens = (profile?.allergens || [])
    .map(normalizeAllergen)
    .filter(Boolean);

  if (selectedAllergens.length === 0) {
    return {
      allowed: true,
      allergy: {
        status: "Not configured",
        conflicts: [],
        message: "No personal allergies selected.",
      },
      warning: null,
    };
  }

  const allergy = getAllergyStatus(dish, profile);

  if (allergy.status === "Conflict") {
    return {
      allowed: allergyConfirmed === true,
      allergy,
      warning: allergy.message,
      error: allergyConfirmed
        ? null
        : "Allergy confirmation is required before adding this dish.",
    };
  }

  return {
    allowed: true,
    allergy,
    warning: allergy.message,
  };
}

// --------------------------------------------------
// ALLERGY PROFILE API
// --------------------------------------------------

app.get("/api/allergies/:userId", (req, res) => {
  res.json({
    profile: getAllergyProfile(req.params.userId),
  });
});

app.put("/api/allergies/:userId", (req, res) => {
  const { allergens, severity, avoidTraceAmounts } = req.body;

  if (!Array.isArray(allergens)) {
    return res.status(400).json({
      error: "Allergens must be an array.",
    });
  }

  if (!["mild", "moderate", "severe"].includes(severity)) {
    return res.status(400).json({
      error: "Invalid allergy severity.",
    });
  }

  const cleanAllergens = [];
  const seen = new Set();

  for (const item of allergens) {
    if (typeof item !== "string") continue;

    const normalized = normalizeAllergen(item);

    if (!normalized) continue;

    if (normalized.length > 100) {
      return res.status(400).json({
        error: "Each allergen must be 100 characters or fewer.",
      });
    }

    if (!seen.has(normalized)) {
      seen.add(normalized);
      cleanAllergens.push(normalized);
    }
  }

  if (cleanAllergens.length > 500) {
    return res.status(400).json({
      error: "Too many allergens in one profile.",
    });
  }

  const profile = {
    allergens: cleanAllergens,
    severity,
    avoidTraceAmounts: avoidTraceAmounts !== false,
    updatedAt: new Date().toISOString(),
  };

  allergyProfiles.set(req.params.userId, profile);

  res.json({
    message: "Allergy profile saved successfully.",
    profile,
  });
});

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get("/", (req, res) => {
  res.json({
    message: "Twin Genie Commerce API is running!",
    restaurants: restaurants.length,
    dishes: dishes.length,
  });
});

// --------------------------------------------------
// DISTANCE CALCULATION
// --------------------------------------------------

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (value) => (value * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// --------------------------------------------------
// RESTAURANTS
// --------------------------------------------------

app.get("/api/restaurants", (req, res) => {
  try {
    const { lat, lng, city, q } = req.query;

    const hasGPS =
      lat !== undefined &&
      lng !== undefined &&
      String(lat).trim() !== "" &&
      String(lng).trim() !== "" &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng)) &&
      Number(lat) >= -90 &&
      Number(lat) <= 90 &&
      Number(lng) >= -180 &&
      Number(lng) <= 180;

    const userLat = Number(lat);
    const userLng = Number(lng);

    const radiusKm = Math.min(
      50,
      Math.max(1, Number(req.query.radiusKm) || 10)
    );

    const keyword = String(q || "").trim().toLowerCase();
    const requestedCity = String(city || "").trim().toLowerCase();

    let results = restaurants.filter((restaurant) => {
      if (restaurant.is_open !== true) return false;

      if (hasGPS) {
        const restaurantLat = Number(restaurant.lat);
        const restaurantLng = Number(restaurant.lng);

        if (
          !Number.isFinite(restaurantLat) ||
          !Number.isFinite(restaurantLng) ||
          restaurantLat < -90 ||
          restaurantLat > 90 ||
          restaurantLng < -180 ||
          restaurantLng > 180
        ) return false;

        const distance = calculateDistance(
          userLat,
          userLng,
          restaurantLat,
          restaurantLng
        );

        if (distance > radiusKm) return false;
      } else if (requestedCity) {
        if (
          String(restaurant.city || "").trim().toLowerCase() !==
          requestedCity
        ) return false;
      } else {
        return false;
      }

      if (keyword) {
        const searchableText = [
          restaurant.name,
          restaurant.city,
          restaurant.cuisine,
          restaurant.description,
        ].filter(Boolean).join(" ").toLowerCase();

        if (!searchableText.includes(keyword)) return false;
      }

      return true;
    });

    if (hasGPS) {
      results = results.map((restaurant) => ({
        ...restaurant,
        distance_km: Number(
          calculateDistance(
            userLat,
            userLng,
            Number(restaurant.lat),
            Number(restaurant.lng)
          ).toFixed(2)
        ),
      }));

      results.sort((a, b) => a.distance_km - b.distance_km);
    }

    res.json({
      restaurants: results,
      total: results.length,
      searchType: hasGPS ? "nearby" : "city",
      radiusKm: hasGPS ? radiusKm : null,
    });
  } catch (error) {
    console.error("Restaurant search error:", error);

    res.status(500).json({
      error: "Unable to search restaurants",
      restaurants: [],
      total: 0,
    });
  }
});

app.get("/api/restaurants/:id", (req, res) => {
  const restaurant = restaurants.find(
    (r) => String(r.id) === String(req.params.id)
  );

  if (!restaurant) {
    return res.status(404).json({
      error: "Restaurant not found",
    });
  }

  res.json(restaurant);
});

app.get("/api/restaurants/:id/menu", (req, res) => {
  const restaurant = restaurants.find(
    (r) => String(r.id) === String(req.params.id)
  );

  if (!restaurant) {
    return res.status(404).json({
      error: "Restaurant not found",
    });
  }

  const menu = dishes.filter(
    (d) => String(d.restaurant_id) === String(restaurant.id)
  );

  res.json({
    restaurant,
    dishes: menu,
    total: menu.length,
  });
});

// --------------------------------------------------
// DISH SEARCH HELPERS
// --------------------------------------------------

function getDishSearchText(dish) {
  const ingredients = Array.isArray(dish.ingredients)
    ? dish.ingredients.map((item) =>
        typeof item === "string"
          ? item
          : item?.name || item?.ingredient || ""
      )
    : [dish.ingredients || ""];

  const allergens = Array.isArray(dish.allergens)
    ? dish.allergens.map((item) =>
        typeof item === "string"
          ? item
          : item?.name || item?.allergen || ""
      )
    : typeof dish.allergens === "string"
      ? [dish.allergens]
      : [];

  return [
    dish.name,
    dish.description,
    dish.category,
    dish.cuisine,
    dish.veg_type,
    ...ingredients,
    ...allergens,
  ].filter(Boolean).join(" ").toLowerCase();
}

function findIngredientMatches(message, userId) {
  const query = normalizeAllergen(message);
  const foundTerms = new Set();

  for (const [key, aliases] of Object.entries(ALLERGEN_ALIASES)) {
    if (containsIngredient(query, key)) {
      foundTerms.add(key);
    }

    for (const alias of aliases) {
      if (containsIngredient(query, alias)) {
        foundTerms.add(alias);
      }
    }
  }

  const profile = getAllergyProfile(userId);

  for (const allergen of profile.allergens || []) {
    if (containsIngredient(query, allergen)) {
      foundTerms.add(allergen);
    }
  }

  const ignored = new Set([
    "dish", "dishes", "food", "containing", "contains",
    "with", "without", "find", "show", "give", "me",
    "some", "please", "want", "need", "recommend",
    "suggest", "looking", "search", "searching", "for",
    "the", "a", "an", "any", "options", "option",
    "under", "rupees", "rs", "price", "cheap", "best",
    "good", "tasty", "eat", "eating", "have", "get",
    "can", "you", "what", "which", "something",
  ]);

  const words = query.split(" ").filter(
    (word) => word.length > 2 && !ignored.has(word)
  );

  for (const word of words) {
    if (
      Object.prototype.hasOwnProperty.call(ALLERGEN_ALIASES, word) ||
      Object.values(ALLERGEN_ALIASES).some((list) =>
        list.includes(word)
      )
    ) {
      foundTerms.add(word);
    }
  }

  if (foundTerms.size === 0) return null;

  const terms = [...foundTerms];

  const matches = dishes
    .filter((dish) => {
      const searchableText = getDishSearchText(dish);

      return terms.some((term) =>
        containsIngredient(searchableText, term)
      );
    })
    .filter((dish) => {
      const price = Number(dish.price);
      return Number.isFinite(price) && price < DEFAULT_MAX_PRICE;
    })
    .map((dish) => {
      const restaurant = restaurants.find(
        (r) => String(r.id) === String(dish.restaurant_id)
      );

      return {
        ...dish,
        restaurant: restaurant || null,
        allergy: profile.allergens.length
          ? getAllergyStatus(dish, profile)
          : null,
      };
    })
    .sort((a, b) => Number(a.price) - Number(b.price))
    .slice(0, 12);

  return { terms, matches };
}

// --------------------------------------------------
// SEARCH DISHES — DEFAULT UNDER ₹300
// --------------------------------------------------

app.get("/api/dishes", (req, res) => {
  try {
    const {
      city,
      veg_type,
      max_price,
      spice_level,
      q,
      restaurant_id,
      userId,
    } = req.query;

    let results = [...dishes];

    const hasCustomBudget = max_price !== undefined && max_price !== "";
    const maximum = hasCustomBudget
      ? Number(max_price)
      : DEFAULT_MAX_PRICE;

    if (!Number.isFinite(maximum) || maximum < 0) {
      return res.status(400).json({
        error: "Invalid maximum price",
      });
    }

    results = results.filter((dish) => {
      const price = Number(dish.price);
      if (!Number.isFinite(price)) return false;

      return hasCustomBudget ? price <= maximum : price < maximum;
    });

    if (veg_type) {
      results = results.filter(
        (d) =>
          String(d.veg_type || "").toLowerCase() ===
          String(veg_type).toLowerCase()
      );
    }

    if (spice_level !== undefined && spice_level !== "") {
      const spice = Number(spice_level);

      if (!Number.isFinite(spice)) {
        return res.status(400).json({
          error: "Invalid spice level",
        });
      }

      results = results.filter((d) => Number(d.spice_level) >= spice);
    }

    if (restaurant_id) {
      results = results.filter(
        (d) => String(d.restaurant_id) === String(restaurant_id)
      );
    }

    if (city) {
      const cityIds = restaurants
        .filter(
          (r) =>
            String(r.city || "").trim().toLowerCase() ===
            String(city).trim().toLowerCase()
        )
        .map((r) => String(r.id));

      results = results.filter((d) =>
        cityIds.includes(String(d.restaurant_id))
      );
    }

    if (q) {
      const keyword = normalizeAllergen(q);

      results = results.filter((dish) =>
        containsIngredient(getDishSearchText(dish), keyword)
      );
    }

    if (userId) {
      const profile = getAllergyProfile(String(userId));

      results = results.map((dish) => ({
        ...dish,
        allergy: profile.allergens.length
          ? getAllergyStatus(dish, profile)
          : null,
      }));
    }

    results.sort((a, b) => Number(a.price) - Number(b.price));

    res.json(results);
  } catch (error) {
    console.error("Dish search error:", error);

    res.status(500).json({
      error: "Unable to search dishes",
    });
  }
});

app.get("/api/dishes/:id", (req, res) => {
  const dish = dishes.find(
    (d) => String(d.id) === String(req.params.id)
  );

  if (!dish) {
    return res.status(404).json({
      error: "Dish not found",
    });
  }

  const userId = req.query.userId;

  if (userId) {
    const profile = getAllergyProfile(String(userId));

    return res.json({
      ...dish,
      allergy: profile.allergens.length
        ? getAllergyStatus(dish, profile)
        : null,
    });
  }

  res.json(dish);
});

// --------------------------------------------------
// CART
// --------------------------------------------------

app.get("/api/cart/:userId", (req, res) => {
  const userId = req.params.userId;
  const cart = carts.get(userId) || [];
  const profile = getAllergyProfile(userId);

  const items = cart.map((item) => {
    const dish = dishes.find(
      (d) => String(d.id) === String(item.dish_id)
    );

    if (!dish) return null;

    return {
      ...dish,
      quantity: item.quantity,
      subtotal: Number(dish.price) * item.quantity,
      allergy: profile.allergens.length
        ? getAllergyStatus(dish, profile)
        : null,
    };
  }).filter(Boolean);

  const total = items.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  res.json({
    userId,
    items,
    total,
  });
});

app.post("/api/cart/:userId/add", (req, res) => {
  const { dish_id, quantity = 1, allergyConfirmed = false } = req.body;
  const userId = req.params.userId;

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return res.status(400).json({
      error: "Quantity must be between 1 and 20",
    });
  }

  const dish = dishes.find(
    (d) => String(d.id) === String(dish_id)
  );

  if (!dish) {
    return res.status(404).json({
      error: "Dish not found",
    });
  }

  const restaurant = restaurants.find(
    (r) => String(r.id) === String(dish.restaurant_id)
  );

  if (!restaurant || restaurant.is_open !== true) {
    return res.status(400).json({
      error: "Restaurant is currently closed",
    });
  }

  const profile = getAllergyProfile(userId);

  const allergyResult = checkAllergyForCart(
    dish,
    profile,
    allergyConfirmed === true
  );

  if (!allergyResult.allowed) {
    return res.status(409).json({
      error: allergyResult.error,
      allergy: allergyResult.allergy,
      requiresConfirmation: true,
    });
  }

  const cart = carts.get(userId) || [];

  if (cart.length > 0) {
    const existingDish = dishes.find(
      (d) => String(d.id) === String(cart[0].dish_id)
    );

    if (
      existingDish &&
      String(existingDish.restaurant_id) !== String(dish.restaurant_id)
    ) {
      return res.status(400).json({
        error: "Please clear your cart before ordering from another restaurant",
      });
    }
  }

  const existing = cart.find(
    (item) => String(item.dish_id) === String(dish_id)
  );

  if (existing) {
    if (existing.quantity + quantity > 20) {
      return res.status(400).json({
        error: "Maximum quantity is 20",
      });
    }

    existing.quantity += quantity;
  } else {
    cart.push({ dish_id, quantity });
  }

  carts.set(userId, cart);

  res.json({
    message: "Dish added successfully",
    cart,
    allergy: allergyResult.allergy,
    warning: allergyResult.warning || null,
  });
});

app.put("/api/cart/:userId/update", (req, res) => {
  const { dish_id, quantity } = req.body;
  const userId = req.params.userId;

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return res.status(400).json({
      error: "Quantity must be between 1 and 20",
    });
  }

  const cart = carts.get(userId) || [];

  const item = cart.find(
    (i) => String(i.dish_id) === String(dish_id)
  );

  if (!item) {
    return res.status(404).json({
      error: "Cart item not found",
    });
  }

  const dish = dishes.find(
    (d) => String(d.id) === String(dish_id)
  );

  if (!dish) {
    return res.status(404).json({
      error: "Dish not found",
    });
  }

  const profile = getAllergyProfile(userId);

  // Quantity changes do not add a new dish, so preserve the cart item.
  const allergyResult = checkAllergyForCart(dish, profile, true);

  if (!allergyResult.allowed) {
    return res.status(409).json({
      error: allergyResult.error,
      allergy: allergyResult.allergy,
    });
  }

  item.quantity = quantity;
  carts.set(userId, cart);

  res.json({
    message: "Cart updated",
    cart,
    allergy: allergyResult.allergy,
    warning: allergyResult.warning || null,
  });
});

app.delete("/api/cart/:userId/remove/:dishId", (req, res) => {
  const cart = carts.get(req.params.userId) || [];

  const updated = cart.filter(
    (i) => String(i.dish_id) !== String(req.params.dishId)
  );

  carts.set(req.params.userId, updated);

  res.json({
    message: "Item removed",
    cart: updated,
  });
});

// --------------------------------------------------
// FOOD CHAT HELPERS
// --------------------------------------------------

function isFoodRelated(message) {
  const text = String(message || "").toLowerCase().trim();

  const foodWords = [
    "food", "eat", "eating", "dish", "dishes", "recipe",
    "cook", "cooking", "restaurant", "restaurants", "menu",
    "order", "cart", "delivery", "breakfast", "lunch", "dinner",
    "snack", "snacks", "dessert", "sweet", "spicy", "spice",
    "biryani", "dosa", "idli", "pizza", "burger", "rice",
    "noodles", "pasta", "chicken", "mutton", "fish", "egg",
    "paneer", "veg", "vegetarian", "vegan", "nonveg", "non-veg",
    "healthy", "health", "nutrition", "protein", "calories",
    "calorie", "diet", "allergy", "allergic", "ingredient",
    "ingredients", "cuisine", "hungry", "hunger", "taste",
    "tasty", "recommend", "recommendation", "suggest",
    "suggestion", "budget", "cheap", "affordable", "price",
    "under", "rupees", "nearby", "near", "open", "closed",
    "rating", "ratings", "mild", "substitute", "replacement",
    "alternative", "hello", "hi", "hey", "hii", "good morning",
    "good evening", "good afternoon", "thank you", "thanks",
    "twin genie", "who are you", "what can you do", "craving",
    "cravings", "thali", "soup", "salad", "sandwich", "wrap",
    "juice", "drink", "beverage", "coffee", "tea", "ice cream",
    "chocolate", "bakery", "cake", "lactose", "gluten", "sugar",
    "salt", "oil", "fibre", "fiber", "carbs", "carbohydrates",
    ...Object.keys(ALLERGEN_ALIASES),
  ];

  return foodWords.some((word) => text.includes(word));
}

function getLocalFoodFallback(message, userId = DEFAULT_USER_ID) {
  const query = normalizeAllergen(message);

  const stopWords = new Set([
    "find", "show", "give", "me", "some", "best", "the", "a",
    "an", "please", "food", "dish", "dishes", "recommend",
    "suggest", "want", "need", "under", "rupees", "rs", "in",
    "near", "nearby", "restaurant", "restaurants", "available",
    "good", "something", "for", "my", "what", "is", "are",
    "can", "you", "i", "to", "eat", "have", "tell", "about",
    "make", "how", "much", "which", "today", "tonight", "options",
    "containing", "contains", "with", "looking", "search",
  ]);

  const keywords = query.split(" ").filter(
    (word) => word.length > 1 && !stopWords.has(word)
  );

  const profile = getAllergyProfile(userId);

  const matches = dishes.map((dish) => {
    const searchableText = getDishSearchText(dish);

    const score = keywords.reduce(
      (total, keyword) =>
        total + (containsIngredient(searchableText, keyword) ? 1 : 0),
      0
    );

    return { dish, score };
  })
    .filter((item) => item.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(a.dish.price) - Number(b.dish.price)
    )
    .slice(0, 6);

  if (matches.length > 0) {
    const recommendations = matches.map(({ dish }) => {
      const restaurant = restaurants.find(
        (r) => String(r.id) === String(dish.restaurant_id)
      );

      const allergy = profile.allergens.length
        ? getAllergyStatus(dish, profile)
        : null;

      return (
        `• ${dish.name} — ₹${dish.price}` +
        (restaurant
          ? ` | ${restaurant.name}, ${restaurant.city}`
          : "") +
        (allergy ? ` | Allergy: ${allergy.status}` : "")
      );
    });

    return (
      "Here are some options I found in our menu! 🧞‍♀️\n\n" +
      recommendations.join("\n") +
      "\n\nWould you like to explore one of these? 💜"
    );
  }

  return (
    "I couldn't find a matching dish in our current menu. 💜\n\n" +
    "Try another ingredient or dish name."
  );
}

// --------------------------------------------------
// AI CHAT + DIRECT INGREDIENT SEARCH
// --------------------------------------------------

app.post("/api/chat", async (req, res) => {
  let mcpClient = null;

  try {
    const message = String(req.body?.message || "").trim();
    const userId = String(req.body?.userId || DEFAULT_USER_ID);

    if (!message) {
      return res.json({
        reply: "What are you craving today? 🍕💜",
        dishes: [],
      });
    }

    if (!isFoodRelated(message)) {
      return res.json({
        reply:
          "I'm your food genie! 🧞‍♀️💜 I can help with food, recipes, " +
          "restaurants, nutrition, menus and food recommendations. " +
          "What would you like to eat?",
        dishes: [],
      });
    }

    const ingredientSearch = findIngredientMatches(message, userId);

    if (ingredientSearch) {
      const profile = getAllergyProfile(userId);

      if (ingredientSearch.matches.length === 0) {
        return res.json({
          intent: "ingredient_search",
          query: ingredientSearch.terms,
          reply:
            `I couldn't find dishes containing ${ingredientSearch.terms.join(", ")} ` +
            "in our current menu. Try another ingredient. 💜",
          dishes: [],
          total: 0,
        });
      }

      return res.json({
        intent: "ingredient_search",
        query: ingredientSearch.terms,
        reply:
          `I found ${ingredientSearch.matches.length} matching dish(es) ` +
          `for ${ingredientSearch.terms.join(", ")}! 🧞‍♀️`,
        dishes: ingredientSearch.matches,
        total: ingredientSearch.matches.length,
        allergyProfile: profile,
      });
    }

    try {
      mcpClient = await connectToMCP(userId);

      const { tools: mcpTools } = await mcpClient.listTools();

      const groqTools = (mcpTools || [])
        .filter((tool) => tool.name !== "place_order")
        .map((tool) => ({
          type: "function",
          function: {
            name: tool.name,
            description: tool.description || "",
            parameters: tool.inputSchema,
          },
        }));

      console.log("MCP connected. Available tools:", groqTools.length);

      if (groq) {
        const messages = [
          {
            role: "system",
            content:
              "You are Twin Genie, a friendly food assistant. " +
              "Answer food-related questions only. Discuss food, recipes, " +
              "restaurants, nutrition, menus and allergies. Be concise. " +
              "Never invent restaurant names, dishes, prices, ingredients, " +
              "allergy verification or order status. Never claim a dish is " +
              "allergy-safe unless ingredients and cross-contact have been " +
              "confirmed. Unknown allergen information is unverified. " +
              "Never place an order without explicit user confirmation.",
          },
          { role: "user", content: message },
        ];

        let completion = await groq.chat.completions.create({
          model: GROQ_MODEL,
          messages,
          ...(groqTools.length
            ? { tools: groqTools, tool_choice: "auto" }
            : {}),
        });

        let assistantMessage = completion.choices?.[0]?.message;
        let rounds = 0;

        while (
          assistantMessage?.tool_calls?.length &&
          rounds < 4
        ) {
          rounds++;
          messages.push(assistantMessage);

          for (const toolCall of assistantMessage.tool_calls) {
            let toolResultText =
              "This service is temporarily unavailable.";

            try {
              const toolName = toolCall.function.name;

              if (toolName === "place_order") {
                throw new Error(
                  "Order placement requires user confirmation."
                );
              }

              const allowedTool = groqTools.find(
                (tool) => tool.function.name === toolName
              );

              if (!allowedTool) {
                throw new Error("Unknown tool requested.");
              }

              const args = JSON.parse(
                toolCall.function.arguments || "{}"
              );

              const result = await mcpClient.callTool({
                name: toolName,
                arguments: args,
              });

              toolResultText = (result.content || [])
                .filter((item) => item.type === "text")
                .map((item) => item.text)
                .join("\n") || "No results were returned.";
            } catch (toolError) {
              console.warn("MCP tool issue:", toolError.message);
            }

            messages.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: toolResultText,
            });
          }

          completion = await groq.chat.completions.create({
            model: GROQ_MODEL,
            messages,
            tools: groqTools,
            tool_choice: "auto",
          });

          assistantMessage = completion.choices?.[0]?.message;
        }

        return res.json({
          reply:
            assistantMessage?.content?.trim() ||
            getLocalFoodFallback(message, userId),
          dishes: [],
        });
      }
    } catch (mcpError) {
      console.warn(
        "MCP unavailable. Continuing without MCP:",
        mcpError.message
      );

      if (mcpClient) {
        await mcpClient.close().catch(() => {});
        mcpClient = null;
      }
    }

    if (groq) {
      const completion = await groq.chat.completions.create({
        model: GROQ_MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are Twin Genie, a friendly food assistant. " +
              "Answer food-related questions concisely. Never invent " +
              "restaurant, dish, price or allergy information. " +
              "Never claim food is allergy-safe without verification.",
          },
          { role: "user", content: message },
        ],
      });

      return res.json({
        reply:
          completion.choices?.[0]?.message?.content?.trim() ||
          getLocalFoodFallback(message, userId),
        dishes: [],
      });
    }

    return res.json({
      reply: getLocalFoodFallback(message, userId),
      dishes: [],
    });
  } catch (error) {
    console.error("Food chat fallback activated:", error.message);

    return res.json({
      reply: getLocalFoodFallback(
        req.body?.message || "",
        req.body?.userId || DEFAULT_USER_ID
      ),
      dishes: [],
    });
  } finally {
    if (mcpClient) {
      await mcpClient.close().catch(() => {});
    }
  }
});

// --------------------------------------------------
// PLACE ORDER — RECHECK EVERY DISH
// --------------------------------------------------

app.post("/api/orders/:userId", (req, res) => {
  const userId = req.params.userId;
  const cart = carts.get(userId) || [];
  const allergyConfirmed = req.body?.allergyConfirmed === true;

  if (cart.length === 0) {
    return res.status(400).json({
      error: "Your cart is empty",
    });
  }

  const items = [];
  const profile = getAllergyProfile(userId);
  const allergyWarnings = [];

  for (const item of cart) {
    const dish = dishes.find(
      (d) => String(d.id) === String(item.dish_id)
    );

    if (!dish) {
      return res.status(400).json({
        error: "A dish in your cart no longer exists",
      });
    }

    const allergyResult = checkAllergyForCart(
      dish,
      profile,
      allergyConfirmed
    );

    if (!allergyResult.allowed) {
      return res.status(409).json({
        error: allergyResult.error ||
          `Allergy confirmation is required for ${dish.name}.`,
        dish: dish.name,
        allergy: allergyResult.allergy,
        requiresConfirmation: true,
      });
    }

    if (allergyResult.warning) {
      allergyWarnings.push({
        dish: dish.name,
        allergy: allergyResult.allergy,
        warning: allergyResult.warning,
      });
    }

    items.push({
      dish_id: dish.id,
      name: dish.name,
      price: Number(dish.price),
      quantity: item.quantity,
      subtotal: Number(dish.price) * item.quantity,
      restaurant_id: dish.restaurant_id,
      prep_minutes: Number(dish.prep_minutes) || 15,
    });
  }

  const restaurantId = items[0].restaurant_id;

  if (
    items.some(
      (item) => String(item.restaurant_id) !== String(restaurantId)
    )
  ) {
    return res.status(400).json({
      error: "Your cart contains items from different restaurants.",
    });
  }

  const restaurant = restaurants.find(
    (r) => String(r.id) === String(restaurantId)
  );

  if (!restaurant || restaurant.is_open !== true) {
    return res.status(400).json({
      error: "Restaurant is closed",
    });
  }

  const total = items.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  const orderId = `TWG-${Date.now()}`;

  const order = {
    orderId,
    userId,
    restaurant,
    items,
    total,
    status: "confirmed",
    allergyWarnings,
    createdAt: new Date().toISOString(),
    estimatedPreparationMinutes: Math.max(
      ...items.map((item) => item.prep_minutes)
    ),
  };

  orders.set(orderId, order);
  carts.set(userId, []);

  res.status(201).json({
    message: "Order placed successfully",
    order,
    allergyWarnings,
  });
});

// --------------------------------------------------
// ORDER DETAILS AND TRACKING
// --------------------------------------------------

app.get("/api/orders/:orderId", (req, res) => {
  const order = orders.get(req.params.orderId);

  if (!order) {
    return res.status(404).json({
      error: "Order not found",
    });
  }

  const elapsedSeconds =
    (Date.now() - new Date(order.createdAt).getTime()) / 1000;

  let status = "confirmed";

  if (elapsedSeconds >= 30) {
    status = "delivered";
  } else if (elapsedSeconds >= 15) {
    status = "out_for_delivery";
  } else if (elapsedSeconds >= 5) {
    status = "preparing";
  }

  order.status = status;

  console.log(
    "Order timer:",
    elapsedSeconds,
    "seconds | Status:",
    status
  );

  res.json(order);
});

// --------------------------------------------------
// USER ORDER HISTORY
// --------------------------------------------------

app.get("/api/orders/user/:userId", (req, res) => {
  const userOrders = Array.from(orders.values()).filter(
    (order) => order.userId === req.params.userId
  );

  res.json(userOrders);
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Twin Genie server running on port ${PORT}`);
});
