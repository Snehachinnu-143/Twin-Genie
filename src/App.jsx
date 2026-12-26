
import { useState, useEffect } from "react";
import "./App.css";

const API = "https://twin-genie.onrender.com";
const USER_ID = "test-user";
const FIRST_RADIUS = 10;
const FALLBACK_RADIUS = 25;

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];

const ALLERGEN_OPTIONS = [
  { category: "Nuts", items: ["peanut", "almond", "cashew", "walnut", "pistachio", "hazelnut", "pecan", "macadamia", "brazil nut", "pine nut"] },
  { category: "Dairy", items: ["milk", "dairy", "cheese", "butter", "cream", "ghee", "curd", "yogurt", "paneer", "whey", "casein"] },
  { category: "Grains", items: ["wheat", "gluten", "barley", "rye", "oats", "semolina", "maida", "malt"] },
  { category: "Eggs and Soy", items: ["egg", "soy", "soya", "tofu"] },
  { category: "Seafood", items: ["fish", "shellfish", "prawn", "shrimp", "crab", "lobster", "oyster", "mussel", "clam", "squid"] },
  { category: "Seeds and Spices", items: ["sesame", "mustard", "sunflower seed", "poppy seed", "chia seed", "flaxseed", "coriander", "cumin", "chilli", "black pepper"] },
  { category: "Vegetables and Legumes", items: ["celery", "corn", "tomato", "potato", "onion", "garlic", "mushroom", "peas", "chickpea", "lentil", "bean", "soybean"] },
  { category: "Fruits", items: ["kiwi", "banana", "avocado", "strawberry", "mango", "pineapple", "apple", "orange", "grape", "papaya"] },
  { category: "Other ingredients", items: ["coconut", "lupin", "sulphites", "sulfites", "yeast", "cocoa", "chocolate", "honey", "gelatin"] },
];

const ALLERGEN_LABELS = {
  peanut: "Peanut / Groundnut",
  almond: "Almond",
  cashew: "Cashew",
  walnut: "Walnut",
  pistachio: "Pistachio",
  milk: "Milk",
  dairy: "Dairy",
  egg: "Egg",
  soy: "Soy",
  soya: "Soya",
  wheat: "Wheat",
  gluten: "Gluten",
  shellfish: "Shellfish",
  prawn: "Prawn",
  shrimp: "Shrimp",
  fish: "Fish",
  sesame: "Sesame",
  mustard: "Mustard",
  sulphites: "Sulphites",
  sulfites: "Sulfites",
};

const foodImageCache = new Map();

const normalize = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/\s*\((regular|large|special|combo|half|full)\)\s*$/i, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const foodSlug = (value = "") =>
  normalize(value).replace(/\s+/g, "-");

let localFoodManifestPromise;

async function loadLocalFoodManifest() {
  if (!localFoodManifestPromise) {
    localFoodManifestPromise = fetch("/food-images/manifest.json")
      .then((response) => response.ok ? response.json() : {})
      .catch(() => ({}));
  }
  return localFoodManifestPromise;
}

async function searchFoodImages(foodName) {
  const name = normalize(foodName);
  if (!name) return [];
  if (foodImageCache.has(name)) return foodImageCache.get(name);

  const manifest = await loadLocalFoodManifest();
  const localImages = manifest[foodSlug(name)];

  if (Array.isArray(localImages) && localImages.length) {
    foodImageCache.set(name, localImages);
    return localImages;
  }

  const keywords = name.split(" ").filter((word) => word.length > 2);
  const searchTerms = [
    `"${name}" Indian food`,
    `${name} Indian dish`,
    `${name} food`,
  ];

  const matches = new Map();

  for (const term of searchTerms) {
    try {
      const params = new URLSearchParams({
        action: "query",
        generator: "search",
        gsrsearch: term,
        gsrnamespace: "6",
        gsrlimit: "30",
        prop: "imageinfo",
        iiprop: "url",
        iiurlwidth: "700",
        format: "json",
        origin: "*",
      });

      const response = await fetch(
        `https://commons.wikimedia.org/w/api.php?${params}`
      );
      if (!response.ok) continue;

      const data = await response.json();
      const pages = Object.values(data.query?.pages || {});

      for (const page of pages) {
        const title = normalize(page.title || "");
        const score = keywords.reduce(
          (total, word) => total + (title.includes(word) ? 1 : 0), 0
        );

        const image = page.imageinfo?.[0]?.thumburl ||
          page.imageinfo?.[0]?.url;

        if (!image || score === 0) continue;

        const previous = matches.get(image);
        if (!previous || score > previous.score) {
          matches.set(image, { image, score, title });
        }
      }

      if (matches.size >= 8) break;
    } catch (error) {
      console.error("Food image search error:", error);
    }
  }

  const images = [...matches.values()]
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, 8)
    .map((item) => item.image);

  foodImageCache.set(name, images);
  return images;
}

function FoodImage({ name, className = "" }) {
  const [images, setImages] = useState([]);
  const [imageIndex, setImageIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setImages([]);
    setImageIndex(0);
    setLoading(true);

    searchFoodImages(name).then((results) => {
      if (!cancelled) {
        setImages(results);
        setLoading(false);
      }
    });

    return () => { cancelled = true; };
  }, [name]);

  useEffect(() => {
    if (loading || images.length < 2) return undefined;
    const rotation = window.setInterval(() => {
      setImageIndex((current) => (current + 1) % images.length);
    }, 3500);
    return () => window.clearInterval(rotation);
  }, [images, loading]);

  if (loading) {
    return <div className={`food-image-unavailable ${className}`}><span>🍽️</span><small>Finding food photos...</small></div>;
  }

  if (!images.length) {
    return <div className={`food-image-unavailable ${className}`}><span>🍽️</span><small>Photo unavailable</small></div>;
  }

  return (
    <div className={`food-photo-gallery ${className}`} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <img
        src={images[imageIndex]}
        alt={`${name} food photo ${imageIndex + 1}`}
        loading="lazy"
        style={{ width: "100%", height: "100%", display: "block", objectFit: "cover" }}
        onError={() => {
          setImages((previous) => previous.filter((_, index) => index !== imageIndex));
          setImageIndex(0);
        }}
      />
      {images.length > 1 && <>
        <button type="button" aria-label="Previous photo" onClick={(event) => {
          event.stopPropagation();
          setImageIndex((current) => (current - 1 + images.length) % images.length);
        }} style={{ position: "absolute", left: 7, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, border: 0, borderRadius: "50%", background: "rgba(16,15,24,.78)", color: "white", cursor: "pointer" }}>‹</button>
        <button type="button" aria-label="Next photo" onClick={(event) => {
          event.stopPropagation();
          setImageIndex((current) => (current + 1) % images.length);
        }} style={{ position: "absolute", right: 7, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, border: 0, borderRadius: "50%", background: "rgba(16,15,24,.78)", color: "white", cursor: "pointer" }}>›</button>
        <span style={{ position: "absolute", right: 8, bottom: 7, padding: "3px 7px", borderRadius: 10, background: "rgba(16,15,24,.78)", color: "white", fontSize: 10 }}>{imageIndex + 1}/{images.length}</span>
      </>}
    </div>
  );
}

async function apiRequest(url, options = {}) {
  const response = await fetch(`${API}${url}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

const getBrowserLocation = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Your browser does not support location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      }),
      (error) => {
        const messages = {
          1: "Location permission was denied. Please allow location access.",
          2: "Your location could not be detected.",
          3: "Location request timed out. Please try again.",
        };
        reject(new Error(messages[error.code] || "Location unavailable."));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  });

const getCityFromMessage = (message) => {
  const value = message.toLowerCase();
  const aliases = {
    bengaluru: ["bengaluru", "bangalore"],
    chennai: ["chennai", "madras"],
    delhi: ["delhi", "new delhi"],
    hyderabad: ["hyderabad"],
    mumbai: ["mumbai", "bombay"],
    pune: ["pune"],
  };

  for (const [city, names] of Object.entries(aliases)) {
    if (names.some((name) => value.includes(name))) {
      return CITIES.find((item) => item.toLowerCase() === city);
    }
  }
  return null;
};

const features = [
  { icon: "🛡️", title: "AI Allergy Guardian", sub: "Food Allergy Alerts" },
  { icon: "💰", title: "Smart Budget Optimizer", sub: "Best Deals" },
  { icon: "🔄", title: "Intelligent Food Replacement", sub: "Always a Choice" },
  { icon: "🌐", title: "Multilingual Genie", sub: "Multiple Languages" },
  { icon: "🚚", title: "Delivery-Time Intelligence", sub: "On-Time Food" },
  { icon: "🔍", title: "Transparent AI Decisions", sub: "Know Why" },
];

async function fetchCart() {
  const data = await apiRequest(`/api/cart/${USER_ID}`);
  return data.items || [];
}

const ALLERGEN_ALIASES = {
  peanut: ["peanut", "groundnut", "arachis", "peanut oil"],
  almond: ["almond"],
  cashew: ["cashew"],
  walnut: ["walnut"],
  pistachio: ["pistachio"],
  hazelnut: ["hazelnut", "filbert"],
  pecan: ["pecan"],
  macadamia: ["macadamia"],
  "brazil nut": ["brazil nut"],
  "pine nut": ["pine nut", "pignoli"],

  milk: ["milk", "dairy", "lactose", "casein", "whey", "milk powder", "paneer", "cheese", "butter", "cream", "ghee", "curd", "yogurt"],
  dairy: ["milk", "dairy", "cheese", "butter", "cream", "ghee", "curd", "yogurt", "paneer", "whey", "casein"],
  cheese: ["cheese", "milk"],
  butter: ["butter", "milk"],
  cream: ["cream", "milk"],
  ghee: ["ghee", "milk"],
  curd: ["curd", "yogurt", "milk"],
  yogurt: ["yogurt", "curd", "milk"],
  paneer: ["paneer", "milk"],
  whey: ["whey", "milk"],
  casein: ["casein", "milk"],

  egg: ["egg", "eggs", "albumin", "ovalbumin", "mayonnaise"],
  soy: ["soy", "soya", "soybean", "tofu", "edamame", "soy sauce"],
  soya: ["soy", "soya", "soybean", "tofu", "edamame"],
  tofu: ["tofu", "soy", "soya"],
  wheat: ["wheat", "maida", "semolina", "suji", "rava", "atta", "durum"],
  gluten: ["gluten", "wheat", "barley", "rye", "malt", "seitan"],
  barley: ["barley", "malt", "gluten"],
  rye: ["rye", "gluten"],
  oats: ["oats"],
  semolina: ["semolina", "suji", "rava", "wheat"],
  maida: ["maida", "wheat"],
  malt: ["malt", "barley", "gluten"],
  shellfish: ["shellfish", "prawn", "shrimp", "crab", "lobster", "oyster", "mussel", "clam"],
  prawn: ["prawn", "shrimp"],
  shrimp: ["shrimp", "prawn"],
  crab: ["crab"],
  lobster: ["lobster"],
  oyster: ["oyster"],
  mussel: ["mussel"],
  clam: ["clam"],
  squid: ["squid", "calamari"],
  fish: ["fish", "fish sauce", "anchovy", "sardine", "tuna", "salmon", "cod", "mackerel"],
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
  soybean: ["soybean", "soy", "soya"],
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

function containsPhrase(text, phrase) {
  const source = normalize(text);
  const target = normalize(phrase);
  if (!source || !target) return false;
  return (` ${source} `).includes(` ${target} `);
}

function allergenMatches(profileAllergen, dishAllergens) {
  const allergen = normalize(profileAllergen);
  const terms = ALLERGEN_ALIASES[allergen] || [allergen];

  return dishAllergens.some((dishItem) =>
    terms.some((term) => containsPhrase(dishItem, term))
  );
}

function getDishSearchText(food) {
  const ingredients = Array.isArray(food.ingredients)
    ? food.ingredients.map((item) =>
        typeof item === "string"
          ? item
          : item?.name || item?.ingredient || ""
      )
    : typeof food.ingredients === "string"
      ? [food.ingredients]
      : [];

  const allergens = Array.isArray(food.allergens)
    ? food.allergens.map((item) =>
        typeof item === "string"
          ? item
          : item?.name || item?.allergen || ""
      )
    : [];

  return normalize([
    food.name,
    food.description,
    food.category,
    food.cuisine,
    ...ingredients,
    ...allergens,
  ].join(" "));
}

function getDishIngredientList(food) {
  const ingredients = Array.isArray(food.ingredients)
    ? food.ingredients.map((item) =>
        typeof item === "string"
          ? item
          : item?.name || item?.ingredient || ""
      )
    : typeof food.ingredients === "string"
      ? food.ingredients.split(/[,;|]/)
      : [];

  const allergens = Array.isArray(food.allergens)
    ? food.allergens.map((item) =>
        typeof item === "string"
          ? item
          : item?.name || item?.allergen || ""
      )
    : typeof food.allergens === "string"
      ? food.allergens.split(/[,;|]/)
      : [];

  return [...ingredients, ...allergens].filter(Boolean);
}

const FOOD_INGREDIENTS = [
  "paneer", "mushroom", "mushrooms", "chicken",
  "biryani", "dosa", "idli", "potato", "tomato",
  "onion", "garlic", "spinach", "broccoli",
  "corn", "peas", "chickpea", "lentil",
  "egg", "fish", "prawn", "shrimp", "cheese",
  "milk", "tofu", "soya", "soy", "mango",
  "banana", "coconut", "chocolate", "rice",
];

function getIngredientSearchTerm(message) {
  const text = normalize(message);

  const knownIngredients = [
    ...new Set([
      ...ALLERGEN_OPTIONS.flatMap((group) => group.items),
      ...FOOD_INGREDIENTS,
    ]),
  ].sort((a, b) => b.length - a.length);

  for (const ingredient of knownIngredients) {
    const singular = ingredient.endsWith("s")
      ? ingredient.slice(0, -1)
      : ingredient;

    if (
      containsPhrase(text, ingredient) ||
      (singular !== ingredient && containsPhrase(text, singular))
    ) {
      return singular;
    }
  }

  const customAllergens = (window.__twinGenieAllergens || [])
    .map(normalize)
    .sort((a, b) => b.length - a.length);

  for (const allergen of customAllergens) {
    if (allergen && containsPhrase(text, allergen)) return allergen;
  }

  return null;
}

function isIngredientSearchRequest(message, ingredient) {
  if (!ingredient) return false;

  const text = normalize(message);
  const searchWords = [
    "containing", "contains", "with", "include", "including",
    "made with", "having", "dish", "dishes", "food", "foods",
    "find", "show", "search", "recommend", "suggest",
    "some", "any", "options", "items", "list",
  ];

  return (
    searchWords.some((word) => containsPhrase(text, word)) ||
    text === normalize(ingredient) ||
    text === `${normalize(ingredient)}s`
  );
}

export default function App() {
  const [foods, setFoods] = useState([]);
  const [allDishes, setAllDishes] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [currentRestaurant, setCurrentRestaurant] = useState(null);
  const [cart, setCart] = useState([]);
  const [message, setMessage] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [activePage, setActivePage] = useState("New Chat");
  const [loadingFoods, setLoadingFoods] = useState(true);
  const [cartLoading, setCartLoading] = useState(false);
  const [orderLoading, setOrderLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [orderStatus, setOrderStatus] = useState("");
  const [locationMode, setLocationMode] = useState("");

  const [allergyProfile, setAllergyProfile] = useState({
    allergens: [],
    severity: "moderate",
    avoidTraceAmounts: true,
  });

  const [customAllergen, setCustomAllergen] = useState("");
  const [allergyLoading, setAllergyLoading] = useState(false);
  const [allergySaving, setAllergySaving] = useState(false);
  const [allergyMessage, setAllergyMessage] = useState("");
  const [allergyError, setAllergyError] = useState("");

  const [chat, setChat] = useState([{
    type: "genie",
    text: "Welcome to Twin Genie! ✨ Tell me what you're craving, and I'll help you discover delicious food near you.",
  }]);

  const totalItems = cart.reduce(
    (sum, item) => sum + Number(item.quantity || 0), 0
  );

  const totalPrice = cart.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0
  );

  useEffect(() => {
    const loadFoods = async () => {
      try {
        const data = await apiRequest("/api/dishes");
        const dishes = Array.isArray(data) ? data : data.dishes || [];
        setFoods(dishes);
        setAllDishes(dishes);
      } catch (error) {
        console.error("Food loading error:", error);
      } finally {
        setLoadingFoods(false);
      }
    };

    const loadCart = async () => {
      try {
        setCart(await fetchCart());
      } catch (error) {
        console.error("Cart loading error:", error);
      }
    };

    const loadAllergyProfile = async () => {
      setAllergyLoading(true);
      try {
        const data = await apiRequest(`/api/allergies/${USER_ID}`);
        const profile = data.profile || data;

        const loadedProfile = {
          allergens: Array.isArray(profile.allergens) ? profile.allergens : [],
          severity: profile.severity || "moderate",
          avoidTraceAmounts: profile.avoidTraceAmounts !== undefined
            ? Boolean(profile.avoidTraceAmounts) : true,
        };

        setAllergyProfile(loadedProfile);
        window.__twinGenieAllergens = loadedProfile.allergens;
      } catch (error) {
        console.error("Allergy profile loading error:", error);
        setAllergyError("Could not load your allergy profile. Check that the backend is running.");
      } finally {
        setAllergyLoading(false);
      }
    };

    loadFoods();
    loadCart();
    loadAllergyProfile();
  }, []);

  useEffect(() => {
    window.__twinGenieAllergens = allergyProfile.allergens;
  }, [allergyProfile.allergens]);

  useEffect(() => {
    if (!activeOrder?.orderId) return undefined;
    let cancelled = false;

    const checkStatus = async () => {
      try {
        const data = await apiRequest(`/api/orders/${activeOrder.orderId}`);
        if (!cancelled) {
          const order = data.order || data;
          setOrderStatus(order.status || "confirmed");
          setActiveOrder((previous) => ({ ...previous, ...order }));
        }
      } catch (error) {
        console.error("Order tracking error:", error);
      }
    };

    checkStatus();
    const timer = setInterval(checkStatus, 4000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeOrder?.orderId]);

  const addReply = (text) => {
    setChat((previous) => [...previous, { type: "genie", text }]);
  };

  const refreshCart = async () => setCart(await fetchCart());

  const toggleAllergen = (allergen) => {
    setAllergyProfile((previous) => {
      const exists = previous.allergens.some(
        (item) => normalize(item) === normalize(allergen)
      );

      return {
        ...previous,
        allergens: exists
          ? previous.allergens.filter((item) => normalize(item) !== normalize(allergen))
          : [...previous.allergens, allergen],
      };
    });

    setAllergyMessage("");
    setAllergyError("");
  };

  const addCustomAllergen = () => {
    const value = customAllergen.trim().replace(/\s+/g, " ");
    if (!value) return;

    const exists = allergyProfile.allergens.some(
      (item) => normalize(item) === normalize(value)
    );

    if (exists) {
      setAllergyError("This allergen is already in your list.");
      return;
    }

    setAllergyProfile((previous) => ({
      ...previous,
      allergens: [...previous.allergens, value],
    }));

    setCustomAllergen("");
    setAllergyMessage("");
    setAllergyError("");
  };

  const saveAllergyProfile = async (event) => {
    event.preventDefault();
    setAllergySaving(true);
    setAllergyMessage("");
    setAllergyError("");

    try {
      const data = await apiRequest(`/api/allergies/${USER_ID}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allergens: allergyProfile.allergens,
          severity: allergyProfile.severity,
          avoidTraceAmounts: allergyProfile.avoidTraceAmounts,
        }),
      });

      const profile = data.profile || data;

      const savedProfile = {
        allergens: Array.isArray(profile.allergens)
          ? profile.allergens : allergyProfile.allergens,
        severity: profile.severity || allergyProfile.severity,
        avoidTraceAmounts: profile.avoidTraceAmounts !== undefined
          ? Boolean(profile.avoidTraceAmounts) : allergyProfile.avoidTraceAmounts,
      };

      setAllergyProfile(savedProfile);
      window.__twinGenieAllergens = savedProfile.allergens;
      setAllergyMessage("Your allergy profile has been saved. 🛡️");
    } catch (error) {
      setAllergyError(error.message);
    } finally {
      setAllergySaving(false);
    }
  };

  // Check every selected allergen against the available dish ingredients.
  const getDishAllergyStatus = (food) => {
    const profileAllergens = allergyProfile.allergens || [];

    if (!profileAllergens.length) {
      return {
        status: "Clear",
        detail: "",
        conflicts: [],
        unchecked: [],
      };
    }

    const dishIngredients = getDishIngredientList(food);

    const conflicts = profileAllergens.filter((allergen) =>
      allergenMatches(allergen, dishIngredients)
    );

    const labels = (items) =>
      items.map((item) => ALLERGEN_LABELS[normalize(item)] || item);

    if (conflicts.length) {
      return {
        status: "Conflict",
        conflicts,
        unchecked: profileAllergens.filter(
          (item) => !conflicts.some((match) => normalize(match) === normalize(item))
        ),
        detail: `Matching allergens: ${labels(conflicts).join(", ")}`,
      };
    }

    return {
      status: "NoMatch",
      conflicts: [],
      unchecked: profileAllergens,
      detail: `No listed ingredient match found for: ${labels(profileAllergens).join(", ")}.`,
    };
  };

  // Retrieve full dish information for cart items.
  const getCartItemAllergyStatus = (item) => {
    const catalogFood = allDishes.find(
      (food) => String(food.id) === String(item.id)
    );

    const combinedFood = catalogFood
      ? {
          ...catalogFood,
          ...item,
          ingredients: catalogFood.ingredients ?? item.ingredients,
          allergens: catalogFood.allergens ?? item.allergens,
        }
      : item;

    return getDishAllergyStatus(combinedFood);
  };

  // Confirm before adding a dish with a detected allergy conflict.
  const addToCart = async (food) => {
    if (cartLoading) return;

    const allergy = getDishAllergyStatus(food);

    if (allergy.status === "Conflict") {
      const proceed = window.confirm(
        `⚠️ ALLERGY WARNING\n\n${allergy.detail}\n\nThis dish has a listed ingredient matching your saved allergy profile. Please verify ingredients and cross-contact with the restaurant.\n\nDo you still want to continue?`
      );

      if (!proceed) return;
    }

    try {
      setCartLoading(true);

      await apiRequest(`/api/cart/${USER_ID}/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dish_id: food.id,
          quantity: 1,
        }),
      });

      await refreshCart();
      setActiveOrder(null);
      setOrderStatus("");
      addReply(`${food.name} has been added to your cart! 🛒`);
    } catch (error) {
      alert(error.message);
    } finally {
      setCartLoading(false);
    }
  };

  const changeQuantity = async (id, change) => {
    const item = cart.find((product) => product.id === id);
    if (!item) return;

    const quantity = Number(item.quantity) + change;

    if (quantity > 20) {
      alert("Maximum quantity is 20.");
      return;
    }

    try {
      setCartLoading(true);

      if (quantity <= 0) {
        await apiRequest(`/api/cart/${USER_ID}/remove/${id}`, {
          method: "DELETE",
        });
      } else {
        await apiRequest(`/api/cart/${USER_ID}/update`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dish_id: id, quantity }),
        });
      }

      await refreshCart();
    } catch (error) {
      alert(error.message);
    } finally {
      setCartLoading(false);
    }
  };

  const removeItem = async (id) => {
    try {
      setCartLoading(true);

      await apiRequest(`/api/cart/${USER_ID}/remove/${id}`, {
        method: "DELETE",
      });

      await refreshCart();
    } catch (error) {
      alert(error.message);
    } finally {
      setCartLoading(false);
    }
  };

  const extractRestaurants = (data) =>
    Array.isArray(data) ? data : data.restaurants || [];

  const showCityRestaurants = async (city, query = "") => {
    const params = new URLSearchParams({ city });
    if (query) params.set("q", query);

    const data = await apiRequest(`/api/restaurants?${params}`);
    const results = extractRestaurants(data);

    setRestaurants(results);
    setFoods([]);
    setCurrentRestaurant(null);
    setLocationMode("city");
    setActivePage("New Chat");

    addReply(results.length
      ? `Here are ${results.length} open restaurants in ${city}. Choose one to explore its menu! 🍽️`
      : `I couldn't find open restaurants in ${city}. Try another city. 💜`);
  };

  const showRestaurants = async (query = "", requestedCity = null) => {
    setLocationLoading(true);
    setRestaurants([]);
    setFoods([]);
    setCurrentRestaurant(null);

    try {
      if (requestedCity) {
        await showCityRestaurants(requestedCity, query);
        return;
      }

      const location = await getBrowserLocation();

      const searchAtRadius = async (radius) => {
        const params = new URLSearchParams({
          lat: String(location.lat),
          lng: String(location.lng),
          radiusKm: String(radius),
        });

        if (query) params.set("q", query);

        const data = await apiRequest(`/api/restaurants?${params}`);
        return extractRestaurants(data);
      };

      let results = await searchAtRadius(FIRST_RADIUS);

      if (results.length) {
        setRestaurants(results);
        setLocationMode("nearby");
        setActivePage("New Chat");
        addReply(`I found ${results.length} open restaurants within ${FIRST_RADIUS} km of your current location! 📍`);
        return;
      }

      results = await searchAtRadius(FALLBACK_RADIUS);
      setRestaurants(results);
      setLocationMode(results.length ? "nearby-expanded" : "nearby");
      setActivePage("New Chat");

      addReply(results.length
        ? `No open restaurants within ${FIRST_RADIUS} km, but I found ${results.length} within ${FALLBACK_RADIUS} km. 📍`
        : `I couldn't find open restaurants within ${FALLBACK_RADIUS} km. Try searching in a city. 💜`);
    } catch (error) {
      console.error("Restaurant search error:", error);

      const city = window.prompt(
        `I couldn't access your GPS location.\nEnter a city:\n${CITIES.join(", ")}`
      );

      if (city) {
        const matchedCity = CITIES.find(
          (item) => item.toLowerCase() === city.trim().toLowerCase()
        );

        if (matchedCity) {
          try {
            await showCityRestaurants(matchedCity, query);
          } catch (cityError) {
            addReply(cityError.message);
          }
        } else {
          addReply("Please enter one of these cities: " + CITIES.join(", "));
        }
      } else {
        addReply(error.message);
      }
    } finally {
      setLocationLoading(false);
    }
  };

  const showMenu = async (restaurant) => {
    try {
      setIsTyping(true);

      const data = await apiRequest(`/api/restaurants/${restaurant.id}/menu`);
      const menuDishes = data.dishes || [];

      setAllDishes((previous) => {
        const merged = [...previous];

        menuDishes.forEach((dish) => {
          if (!merged.some((item) => String(item.id) === String(dish.id))) {
            merged.push(dish);
          }
        });

        return merged;
      });

      setCurrentRestaurant(data.restaurant || restaurant);
      setFoods(menuDishes);
      setRestaurants([]);
      setActivePage("New Chat");

      addReply(`Here's the menu at ${restaurant.name}. Choose anything you'd like! 🍽️`);
    } catch (error) {
      addReply(`I couldn't load this menu: ${error.message}`);
    } finally {
      setIsTyping(false);
    }
  };

  const showBudgetFoods = async () => {
    try {
      setIsTyping(true);

      const data = await apiRequest("/api/dishes");
      const results = Array.isArray(data) ? data : data.dishes || [];

      setAllDishes(results);
      setFoods(results);
      setRestaurants([]);
      setCurrentRestaurant(null);

      addReply("Here are food options priced under ₹300! 💰");
    } catch (error) {
      addReply(error.message);
    } finally {
      setIsTyping(false);
    }
  };

  const searchIngredientFoods = async (ingredient, city = null) => {
    const data = await apiRequest("/api/dishes");
    const allFoods = Array.isArray(data) ? data : data.dishes || [];

    setAllDishes(allFoods);

    const normalizedIngredient = normalize(ingredient);
    const terms = ALLERGEN_ALIASES[normalizedIngredient] || [normalizedIngredient];

    const results = allFoods.filter((food) => {
      const searchText = getDishSearchText(food);
      return terms.some((term) => containsPhrase(searchText, term));
    });

    const cityResults = city
      ? results.filter((food) => {
          const restaurant = restaurants.find(
            (item) => String(item.id) === String(food.restaurant_id)
          );

          return !restaurant ||
            normalize(restaurant.city) === normalize(city);
        })
      : results;

    setFoods(cityResults);
    setRestaurants([]);
    setCurrentRestaurant(null);
    setLocationMode(city ? "city" : "");
    setActivePage("New Chat");

    if (cityResults.length) {
      addReply(`I found ${cityResults.length} dishes containing or mentioning ${ingredient}. Check Allergy Guardian alerts before ordering. 🍽️`);
    } else {
      addReply(`I couldn't find ${ingredient} dishes in the currently available menu dataset. The search checked dish names, descriptions, categories, cuisines, ingredients and allergen fields. Try another ingredient or search term. 💜`);
    }
  };

  const sendMessage = async () => {
    const userText = message.trim();
    if (!userText || isTyping || locationLoading) return;

    setChat((previous) => [
      ...previous,
      { type: "user", text: userText },
    ]);

    setMessage("");
    setIsTyping(true);

    const lower = userText.toLowerCase();
    const city = getCityFromMessage(userText);

    try {
      const nearbyIntent = /\b(nearby|near me|around me|close to me|closest|near my location|restaurants near)\b/.test(lower);
      const restaurantIntent = /\b(show|find|search|recommend|suggest|list|get)\b.*\brestaurants?\b|\brestaurants?\b/.test(lower);
      const menuIntent = /\b(menu|view menu|show menu)\b/.test(lower);
      const budgetIntent = /\b(under|below|less than)\s*₹?\s*200\b|\bunder 200\b/.test(lower);

      const ingredient = getIngredientSearchTerm(userText);
      const ingredientSearchIntent = isIngredientSearchRequest(userText, ingredient);

      if (ingredientSearchIntent) {
        await searchIngredientFoods(ingredient, city);
        return;
      }

      const correctedText = lower.replace(/\bbriyani\b/g, "biryani");

      const matchedDish = foods.find((food) => {
        const dishName = normalize(food.name || "");
        return dishName.length > 2 && correctedText.includes(dishName);
      });

      const foodKeywords = /\b(biryani|pizza|dosa|burger|noodles|rice|paneer|chicken|idli|vada|upma|pongal|poori|parotta|chapati|roti|meals|thali|sandwich|pasta|soup|salad|dessert|cake|ice cream|uttapam|puri|vada pav|fried rice|momos|pulao|paratha|gulab jamun|samosa|pakora|pav bhaji|mushroom|mushrooms|tomato|potato|onion|garlic|corn|peas|chickpea|lentil|spinach|broccoli)\b/;

      const foodIntent = Boolean(matchedDish) || foodKeywords.test(correctedText);

      if (nearbyIntent) {
        await showRestaurants();
        return;
      }

      if (restaurantIntent && !city && !foodIntent && !menuIntent) {
        await showRestaurants();
        return;
      }

      if (city && restaurantIntent) {
        await showRestaurants("", city);
        return;
      }

      if (city && /\b(food|dishes|menu)\b/.test(lower)) {
        await showRestaurants("", city);
        return;
      }

      if (budgetIntent && !foodIntent) {
        await showBudgetFoods();
        return;
      }

      if (menuIntent && currentRestaurant) {
        await showMenu(currentRestaurant);
        return;
      }

      if (foodIntent) {
        let keyword = matchedDish?.name || "";

        if (!keyword) {
          keyword = correctedText
            .replace(/\b(please|find|search|show|recommend|suggest|get|give|me|some|i want|i need|order|food|nearby|near me)\b/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        }

        const params = new URLSearchParams();

        if (keyword) params.set("q", keyword);
        if (city) params.set("city", city);
        if (budgetIntent) params.set("max_price", "200");

        const data = await apiRequest(`/api/dishes?${params}`);
        const results = Array.isArray(data) ? data : data.dishes || [];

        setFoods(results);

        setAllDishes((previous) => {
          const merged = [...previous];

          results.forEach((dish) => {
            if (!merged.some((item) => String(item.id) === String(dish.id))) {
              merged.push(dish);
            }
          });

          return merged;
        });

        setRestaurants([]);
        setCurrentRestaurant(null);
        setLocationMode(city ? "city" : "");
        setActivePage("New Chat");

        if (!results.length) {
          addReply("No matching dishes found. Try another food name. 💜");
        }

        return;
      }

      const data = await apiRequest("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userText }),
      });

      addReply(data.reply || "How can I help you?");
    } catch (error) {
      console.error("Twin Genie error:", error);
      addReply(`Sorry! I couldn't complete that request. ${error.message} 💜`);
    } finally {
      setIsTyping(false);
    }
  };

  const placeOrder = async () => {
    if (!cart.length) {
      alert("Please add food to your cart first!");
      return;
    }

    const cartConflicts = cart
      .map((item) => ({
        name: item.name,
        allergy: getCartItemAllergyStatus(item),
      }))
      .filter((item) => item.allergy.status === "Conflict");

    if (cartConflicts.length) {
      const warningText = cartConflicts.map(
        (item) => `${item.name}: ${item.allergy.detail}`
      ).join("\n");

      const proceed = window.confirm(
        `⚠️ ALLERGY WARNING\n\nThe following cart items match your saved allergy profile:\n\n${warningText}\n\nPlease confirm ingredients and cross-contact with the restaurant. Do you still want to place this order?`
      );

      if (!proceed) return;
    }

    try {
      setOrderLoading(true);

      const data = await apiRequest(`/api/orders/${USER_ID}`, {
        method: "POST",
      });

      const order = data.order;

      setActiveOrder(order);
      setOrderStatus(order.status || "confirmed");
      setCart([]);

      alert(`Order placed successfully! 🎉\nOrder ID: ${order.orderId}`);
    } catch (error) {
      alert(error.message);
    } finally {
      setOrderLoading(false);
    }
  };

  const statusLabels = {
    confirmed: "Order Confirmed! ✓",
    preparing: "Food is being prepared 🍳",
    out_for_delivery: "Out for Delivery 🚚",
    delivered: "Delivered! Enjoy your meal 🎉",
  };

  const trackingSteps = [
    { key: "confirmed", label: "Order Confirmed" },
    { key: "preparing", label: "Food Preparation" },
    { key: "out_for_delivery", label: "Out for Delivery" },
    { key: "delivered", label: "Delivered" },
  ];

  const statusIndex = trackingSteps.findIndex(
    (step) => step.key === orderStatus
  );

  // Shared allergy warning used on food cards and cart items.
  const renderAllergyWarning = (allergy) => {
    if (allergy.status === "Clear") return null;

    if (allergy.status === "Conflict") {
      return (
        <div className="allergy-warning">
          <strong>⚠️ Allergy conflict detected</strong>
          <p>{allergy.detail}</p>
          <p>
            This dish has a listed ingredient matching your saved allergy profile.
            Verify the ingredients and possible cross-contact directly with the restaurant.
          </p>
        </div>
      );
    }

    return (
      <div className="allergy-warning">
        <strong>🛡️ Allergy profile checked</strong>
        <p>{allergy.detail}</p>
        <p>
          No listed match does not guarantee safety. Ingredient completeness
          and kitchen cross-contact have not been confirmed.
        </p>
      </div>
    );
  };

  return (
    <div className="twin-app">
      <aside className="sidebar">
        <div className="mascot">🧞‍♀️</div>

        <div className="sidebar-brand">
          <h1>Twin Genie</h1>
          <p>Your Personal AI Food-Ordering Assistant ✨</p>
        </div>

        <nav className="side-navigation">
          {[
            ["💬", "New Chat"],
            ["▣", "My Orders"],
            ["♡", "Favourites"],
            ["⚙", "Settings"],
          ].map(([icon, name]) => (
            <button
              key={name}
              className={activePage === name ? "side-link selected" : "side-link"}
              onClick={() => setActivePage(name)}
            >
              <span>{icon}</span>{name}
            </button>
          ))}
        </nav>

        <div className="sidebar-promo">
          <p>Smart Food. ❤️</p>
          <p>Happier You.</p>
          <div className="promo-food">🍔</div>
          <span>✨</span>
        </div>

        <div className="sidebar-bottom">Made with 💜 for food lovers</div>
      </aside>

      <main className="chat-area">
        <header className="chat-topbar">
          <div className="online-status">
            <span className="online-dot"></span>Online
          </div>

          <button
            className="speak-button"
            onClick={() => alert("Voice ordering coming soon!")}
          >
            🎙 Speak
          </button>
        </header>

        <section className="conversation">
          {activePage === "New Chat" ? (
            <>
              {chat.map((item, index) => (
                <div className={`chat-row ${item.type}`} key={index}>
                  {item.type === "genie" && (
                    <div className="mini-mascot">🧞‍♀️</div>
                  )}

                  <div className="chat-bubble">{item.text}</div>

                  {item.type === "user" && (
                    <div className="user-avatar">👤</div>
                  )}
                </div>
              ))}

              {(isTyping || locationLoading) && (
                <div className="chat-row genie">
                  <div className="mini-mascot">🧞‍♀️</div>
                  <div className="chat-bubble">
                    {locationLoading
                      ? "Finding restaurants near your location... 📍"
                      : "Twin Genie is finding your food... ✨"}
                  </div>
                </div>
              )}

              {restaurants.length > 0 && (
                <div className="restaurant-results">
                  <h2>📍 Restaurants near you</h2>

                  {locationMode === "nearby-expanded" && (
                    <p className="results-note">
                      Expanded search: within 25 km, nearest first.
                    </p>
                  )}

                  {restaurants.map((restaurant) => (
                    <article className="restaurant-card" key={restaurant.id}>
                      <div className="restaurant-card-info">
                        <h3>{restaurant.name}</h3>
                        <p>
                          📍 {restaurant.city}
                          {restaurant.distance_km != null &&
                            ` · ${Number(restaurant.distance_km).toFixed(1)} km away`}
                        </p>
                        <p>
                          ⭐ {restaurant.rating || "New"}
                          {restaurant.cuisine ? ` · ${restaurant.cuisine}` : ""}
                        </p>
                        <p>🚚 {restaurant.delivery_time || "Delivery time varies"}</p>
                        <p>{restaurant.is_open ? "🟢 Open now" : "Closed"}</p>
                      </div>

                      <button onClick={() => showMenu(restaurant)}>
                        View Menu →
                      </button>
                    </article>
                  ))}
                </div>
              )}

              {currentRestaurant && foods.length > 0 && (
                <div className="menu-heading">
                  <h2>🍽️ {currentRestaurant.name} Menu</h2>
                  <button onClick={() => {
                    setCurrentRestaurant(null);
                    setFoods([]);
                  }}>
                    Back to restaurants
                  </button>
                </div>
              )}

              {foods.length > 0 && (
                <div className="recommendation-grid">
                  {foods.map((food) => {
                    const allergy = getDishAllergyStatus(food);

                    return (
                      <article className="recommendation-card" key={food.id}>
                        <div className="recommendation-image">
                          <FoodImage name={food.name} />
                          <label>
                            {food.veg_type === "veg"
                              ? "Veg"
                              : food.veg_type === "egg"
                                ? "Egg"
                                : "Non-Veg"}
                          </label>
                        </div>

                        <div className="recommendation-details">
                          <h3>{food.name}</h3>
                          <strong>₹{food.price}</strong>
                          <p>Spice level: {food.spice_level ?? "--"}/5</p>
                          <p>{food.prep_minutes || "--"} min preparation</p>

                          {allergyProfile.allergens.length > 0 &&
                            renderAllergyWarning(allergy)}

                          <button
                            onClick={() => addToCart(food)}
                            disabled={cartLoading}
                          >
                            {cartLoading ? "Please wait..." : "Add to Cart"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {!restaurants.length && !foods.length && !loadingFoods && (
                <div className="suggestion-buttons">
                  <button onClick={() => showRestaurants()}>
                    📍 Nearby restaurants
                  </button>
                  <button onClick={showBudgetFoods}>
                    💰 Under ₹300
                  </button>
                  <button onClick={() => setMessage("Find biryani")}>
                    🍚 Find biryani
                  </button>
                  <button onClick={() => setMessage("Find mushroom containing dishes")}>
                    🍄 Find mushroom dishes
                  </button>
                </div>
              )}

              {loadingFoods && <p>Loading delicious food... 🍽️</p>}
            </>
          ) : activePage === "Settings" ? (
            <div className="page-placeholder allergy-settings">
              <div>🛡️</div>
              <h2>AI Allergy Guardian</h2>
              <p>
                Add your allergies so Twin Genie can check food choices,
                cart items and orders against your profile.
              </p>

              {allergyLoading ? (
                <p>Loading your allergy profile...</p>
              ) : (
                <form className="allergy-form" onSubmit={saveAllergyProfile}>
                  <h3>My allergens</h3>
                  <p>
                    Select every allergen you need to avoid.
                    You can also type any other allergen below.
                  </p>

                  {ALLERGEN_OPTIONS.map((group) => (
                    <div className="allergen-group" key={group.category}>
                      <h4>{group.category}</h4>

                      <div className="allergen-options">
                        {group.items.map((allergen) => (
                          <label className="allergen-option" key={allergen}>
                            <input
                              type="checkbox"
                              checked={allergyProfile.allergens.some(
                                (item) => normalize(item) === normalize(allergen)
                              )}
                              onChange={() => toggleAllergen(allergen)}
                            />
                            <span>
                              {ALLERGEN_LABELS[allergen] ||
                                allergen.replace(/\b\w/g, (letter) => letter.toUpperCase())}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  <h3>Add your own allergen</h3>

                  <div className="custom-allergen-row">
                    <input
                      type="text"
                      value={customAllergen}
                      onChange={(event) => setCustomAllergen(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addCustomAllergen();
                        }
                      }}
                      placeholder="Type any allergy or ingredient..."
                    />

                    <button type="button" onClick={addCustomAllergen}>
                      Add
                    </button>
                  </div>

                  <p className="allergy-helper-text">
                    You can add any ingredient or allergen that is not in the list.
                    There is no fixed limit in the app interface.
                  </p>

                  {allergyProfile.allergens.length > 0 && (
                    <div className="selected-allergens">
                      <strong>
                        Selected allergens ({allergyProfile.allergens.length}):
                      </strong>

                      <div>
                        {allergyProfile.allergens.map((allergen) => (
                          <span className="allergen-chip" key={allergen}>
                            {ALLERGEN_LABELS[normalize(allergen)] || allergen}
                            <button
                              type="button"
                              aria-label={`Remove ${allergen}`}
                              onClick={() => toggleAllergen(allergen)}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <h3>Allergy severity</h3>

                  <select
                    value={allergyProfile.severity}
                    onChange={(event) =>
                      setAllergyProfile((previous) => ({
                        ...previous,
                        severity: event.target.value,
                      }))
                    }
                  >
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe</option>
                  </select>

                  <label className="trace-option">
                    <input
                      type="checkbox"
                      checked={allergyProfile.avoidTraceAmounts}
                      onChange={(event) =>
                        setAllergyProfile((previous) => ({
                          ...previous,
                          avoidTraceAmounts: event.target.checked,
                        }))
                      }
                    />
                    Avoid trace amounts and possible cross-contact
                  </label>

                  <button
                    className="save-allergy-button"
                    type="submit"
                    disabled={allergySaving}
                  >
                    {allergySaving ? "Saving Profile..." : "Save Allergy Profile 🛡️"}
                  </button>

                  {allergyMessage && (
                    <p className="allergy-success">{allergyMessage}</p>
                  )}

                  {allergyError && (
                    <p className="allergy-error">{allergyError}</p>
                  )}
                </form>
              )}

              <div className="allergy-safety-note">
                <strong>Important safety information</strong>
                <p>
                  A dish without a listed allergen is not automatically safe.
                  Ingredient lists and kitchen cross-contact may be unknown.
                  Always confirm ingredients and food preparation practices
                  directly with the restaurant, especially for severe allergies.
                  Twin Genie does not replace medical advice.
                </p>
                <p>
                  A known ingredient match triggers a warning.
                  No match in the available data does not guarantee that a dish
                  is allergen-free.
                </p>
              </div>
            </div>
          ) : (
            <div className="page-placeholder">
              <div>✨</div>
              <h2>{activePage}</h2>
              <p>Your {activePage.toLowerCase()} section will appear here.</p>
              <button onClick={() => setActivePage("New Chat")}>
                Back to New Chat
              </button>
            </div>
          )}
        </section>

        <form
          className="message-input-area"
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage();
          }}
        >
          <button
            type="button"
            className="mic-button"
            onClick={() => alert("Voice feature coming soon!")}
          >
            🎙
          </button>

          <input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Type or speak your order..."
          />

          <button
            type="submit"
            className="send-button"
            disabled={isTyping || locationLoading}
          >
            ➤
          </button>
        </form>
      </main>

      <aside className="right-sidebar">
        <section className="cart-panel">
          <h2>🛒 Your Cart ({totalItems} items)</h2>

          {cart.length === 0 ? (
            <div className="empty-cart">
              <span>🥗</span>
              <p>Your cart is waiting for something delicious!</p>
            </div>
          ) : (
            <div className="cart-items">
              {cart.map((item) => {
                const allergy = getCartItemAllergyStatus(item);

                return (
                  <div className="cart-product" key={item.id}>
                    <div className="cart-product-image">
                      <FoodImage name={item.name} />
                    </div>

                    <div className="cart-product-info">
                      <h3>{item.name}</h3>
                      <strong>₹{item.price}</strong>

                      {allergyProfile.allergens.length > 0 &&
                        renderAllergyWarning(allergy)}

                      <div className="quantity-control">
                        <button
                          type="button"
                          disabled={cartLoading}
                          onClick={() => changeQuantity(item.id, -1)}
                        >
                          −
                        </button>

                        <span>{item.quantity}</span>

                        <button
                          type="button"
                          disabled={cartLoading}
                          onClick={() => changeQuantity(item.id, 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <button
                      className="delete-button"
                      type="button"
                      disabled={cartLoading}
                      onClick={() => removeItem(item.id)}
                    >
                      🗑️
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="cart-total">
            <strong>Total</strong>
            <strong>₹{totalPrice}</strong>
          </div>

          <button
            className="place-order-button"
            onClick={placeOrder}
            disabled={orderLoading || cartLoading || cart.length === 0}
          >
            {orderLoading ? "Placing Order..." : "Place Order 🚀"}
          </button>

          {allergyProfile.allergens.length > 0 && (
            <p className="cart-allergy-note">
              🛡️ Your saved allergy profile is active. Please verify ingredients
              and possible cross-contact with the restaurant before ordering.
            </p>
          )}
        </section>

        <section className="tracking-panel">
          <h2>Order Tracking</h2>

          <div className="tracking-status">
            <div className="delivery-illustration">🚚</div>
            <div>
              <strong>
                {activeOrder
                  ? statusLabels[orderStatus] || "Order Confirmed! ✓"
                  : "Waiting for Order"}
              </strong>
              <p>
                {activeOrder
                  ? activeOrder.orderId
                  : "Your order will appear here"}
              </p>
            </div>
          </div>

          <div className="tracking-steps">
            {trackingSteps.map((step, index) => (
              <div className="tracking-step" key={step.key}>
                <span
                  className={
                    activeOrder && statusIndex >= index
                      ? "step-dot completed"
                      : "step-dot"
                  }
                ></span>
                <p>{step.label}</p>
              </div>
            ))}
          </div>

          <div className="delivery-time">
            Status: {activeOrder ? orderStatus || "Checking..." : "--"}
          </div>
        </section>
      </aside>

      <footer className="features-bar">
        {features.map((feature) => (
          <div className="feature-card" key={feature.title}>
            <span>{feature.icon}</span>
            <div>
              <strong>{feature.title}</strong>
              <p>{feature.sub}</p>
            </div>
          </div>
        ))}
      </footer>
    </div>
  );
}
