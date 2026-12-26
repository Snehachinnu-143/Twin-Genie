
import { useState, useEffect } from "react";
import "./App.css";

const API = "http://localhost:5000";
const USER_ID = "test-user";
const FIRST_RADIUS = 10;
const FALLBACK_RADIUS = 25;

const CITIES = [
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Pune",
];

// Cache image searches so each dish is searched only once per session.
const foodImageCache = new Map();

const normalize = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/\s*\((regular|large|special|combo|half|full)\)\s*$/i, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function searchFoodImage(foodName) {
  const name = normalize(foodName);

  if (!name) return null;

  if (foodImageCache.has(name)) {
    return foodImageCache.get(name);
  }

  const searchTerms = [
    `${name} Indian food`,
    `${name} dish food`,
  ];

  for (const term of searchTerms) {
    try {
      const params = new URLSearchParams({
        action: "query",
        generator: "search",
        gsrsearch: term,
        gsrnamespace: "6",
        gsrlimit: "10",
        prop: "imageinfo",
        iiprop: "url",
        iiurlwidth: "600",
        format: "json",
        origin: "*",
      });

      const response = await fetch(
        `https://commons.wikimedia.org/w/api.php?${params.toString()}`
      );

      if (!response.ok) continue;

      const data = await response.json();
      const pages = Object.values(data.query?.pages || {});

      const keywords = name
        .split(" ")
        .filter((word) => word.length > 2);

      const ranked = pages
        .map((page) => {
          const title = normalize(page.title || "");

          const score = keywords.reduce(
            (total, word) =>
              total + (title.includes(word) ? 1 : 0),
            0
          );

          const image =
            page.imageinfo?.[0]?.thumburl ||
            page.imageinfo?.[0]?.url ||
            null;

          return { image, score };
        })
        .filter((item) => item.image)
        .sort((a, b) => b.score - a.score);

      if (ranked.length && ranked[0].score > 0) {
        foodImageCache.set(name, ranked[0].image);
        return ranked[0].image;
      }
    } catch (error) {
      console.error("Food image search error:", error);
    }
  }

  foodImageCache.set(name, null);
  return null;
}

function FoodImage({ name, className = "" }) {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    setImage(null);
    setLoading(true);

    searchFoodImage(name).then((result) => {
      if (!cancelled) {
        setImage(result);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [name]);

  if (loading) {
    return (
      <div className={`food-image-unavailable ${className}`}>
        <span>ðŸ½ï¸</span>
        <small>Finding food photo...</small>
      </div>
    );
  }

  if (!image) {
    return (
      <div className={`food-image-unavailable ${className}`}>
        <span>ðŸ½ï¸</span>
        <small>Photo unavailable</small>
      </div>
    );
  }

  return (
    <img
      className={className}
      src={image}
      alt={`${name} food`}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  );
}

async function apiRequest(url, options = {}) {
  const response = await fetch(`${API}${url}`, options);

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong");
  }

  return data;
}

const getBrowserLocation = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Your browser does not support location."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }),
      (error) => {
        const messages = {
          1: "Location permission was denied. Please allow location access.",
          2: "Your location could not be detected.",
          3: "Location request timed out. Please try again.",
        };

        reject(
          new Error(messages[error.code] || "Location unavailable.")
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 60000,
      }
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
      return CITIES.find(
        (item) => item.toLowerCase() === city
      );
    }
  }

  return null;
};

const features = [
  { icon: "ðŸ›¡ï¸", title: "AI Allergy Guardian", sub: "Safe Food" },
  { icon: "ðŸ’°", title: "Smart Budget Optimizer", sub: "Best Deals" },
  { icon: "ðŸ”„", title: "Intelligent Food Replacement", sub: "Always a Choice" },
  { icon: "ðŸŒ", title: "Multilingual Genie", sub: "Multiple Languages" },
  { icon: "ðŸ•’", title: "Delivery-Time Intelligence", sub: "On-Time Food" },
  { icon: "ðŸ”Ž", title: "Transparent AI Decisions", sub: "Know Why" },
];

async function fetchCart() {
  const data = await apiRequest(`/api/cart/${USER_ID}`);
  return data.items || [];
}

export default function App() {
  const [foods, setFoods] = useState([]);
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

  const [chat, setChat] = useState([
    {
      type: "genie",
      text: "Welcome to Twin Genie! âœ¨ Tell me what you're craving, and I'll help you discover delicious food near you.",
    },
  ]);

  const totalItems = cart.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  const totalPrice = cart.reduce(
    (sum, item) =>
      sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );

  useEffect(() => {
    const loadFoods = async () => {
      try {
        const data = await apiRequest("/api/dishes");
        setFoods(Array.isArray(data) ? data : data.dishes || []);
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

    loadFoods();
    loadCart();
  }, []);

  useEffect(() => {
    if (!activeOrder?.orderId) return;

    let cancelled = false;

    const checkStatus = async () => {
      try {
        const data = await apiRequest(
          `/api/orders/${activeOrder.orderId}`
        );

        if (!cancelled) {
          const order = data.order || data;

          setOrderStatus(order.status || "confirmed");

          setActiveOrder((previous) => ({
            ...previous,
            ...order,
          }));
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
    setChat((previous) => [
      ...previous,
      { type: "genie", text },
    ]);
  };

  const refreshCart = async () => {
    setCart(await fetchCart());
  };

  const addToCart = async (food) => {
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

      addReply(`${food.name} has been added to your cart! ðŸ›’`);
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
        await apiRequest(
          `/api/cart/${USER_ID}/remove/${id}`,
          { method: "DELETE" }
        );
      } else {
        await apiRequest(`/api/cart/${USER_ID}/update`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dish_id: id,
            quantity,
          }),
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

      await apiRequest(
        `/api/cart/${USER_ID}/remove/${id}`,
        { method: "DELETE" }
      );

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

    const data = await apiRequest(
      `/api/restaurants?${params.toString()}`
    );

    const results = extractRestaurants(data);

    setRestaurants(results);
    setFoods([]);
    setCurrentRestaurant(null);
    setLocationMode("city");
    setActivePage("New Chat");

    if (!results.length) {
      addReply(
        `I couldn't find open restaurants in ${city}. Try another city or a different search. ðŸ’œ`
      );
    } else {
      addReply(
        `Here are ${results.length} open restaurants in ${city}. Choose one to explore its menu! ðŸ½ï¸`
      );
    }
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

        const data = await apiRequest(
          `/api/restaurants?${params.toString()}`
        );

        return extractRestaurants(data);
      };

      let results = await searchAtRadius(FIRST_RADIUS);

      if (results.length > 0) {
        setRestaurants(results);
        setLocationMode("nearby");
        setActivePage("New Chat");

        addReply(
          `I found ${results.length} open restaurants within ${FIRST_RADIUS} km of your current location! ðŸ“`
        );

        return;
      }

      results = await searchAtRadius(FALLBACK_RADIUS);

      setRestaurants(results);
      setLocationMode(results.length ? "nearby-expanded" : "nearby");
      setActivePage("New Chat");

      if (results.length > 0) {
        addReply(
          `No open restaurants were found within ${FIRST_RADIUS} km, but I found ${results.length} open restaurants within ${FALLBACK_RADIUS} km. ðŸ“`
        );
      } else {
        addReply(
          `I couldn't find open restaurants within ${FALLBACK_RADIUS} km of your current location. Try searching in a city or check your location permission. ðŸ’œ`
        );
      }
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
          addReply(
            "Please enter one of these cities: " + CITIES.join(", ")
          );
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

      const data = await apiRequest(
        `/api/restaurants/${restaurant.id}/menu`
      );

      setCurrentRestaurant(data.restaurant || restaurant);
      setFoods(data.dishes || []);
      setRestaurants([]);
      setActivePage("New Chat");

      addReply(
        `Here's the menu at ${restaurant.name}. Choose anything you'd like! ðŸ˜‹`
      );
    } catch (error) {
      addReply(`I couldn't load this menu: ${error.message}`);
    } finally {
      setIsTyping(false);
    }
  };

  const showBudgetFoods = async () => {
    try {
      setIsTyping(true);

      const data = await apiRequest("/api/dishes?max_price=200");

      const results = Array.isArray(data)
        ? data
        : data.dishes || [];

      setFoods(results);
      setRestaurants([]);
      setCurrentRestaurant(null);

      addReply("Here are food options priced at â‚¹200 or less! ðŸ’°");
    } catch (error) {
      addReply(error.message);
    } finally {
      setIsTyping(false);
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
      const nearbyIntent =
        /\b(nearby|near me|around me|close to me|closest|near my location|restaurants near)\b/.test(lower);

      const restaurantIntent =
        /\b(show|find|search|recommend|suggest|list|get)\b.*\brestaurants?\b|\brestaurants?\b/.test(lower);

      const menuIntent =
        /\b(menu|view menu|show menu)\b/.test(lower);

      const budgetIntent =
        /\b(under|below|less than)\s*â‚¹?\s*200\b|\bunder 200\b/.test(lower);

      const correctedText = lower.replace(/\bbriyani\b/g, "biryani");
      const matchedDish = foods.find((food) => {
        const dishName = normalize(food.name || "");
        return dishName.length > 2 && correctedText.includes(dishName);
      });
      const foodIntent =
        Boolean(matchedDish) ||
        /\b(biryani|pizza|dosa|burger|noodles|rice|paneer|chicken|idli|parotta|chapati|roti|meals|thali|sandwich|pasta|soup|salad|dessert|cake|ice cream)\b/.test(correctedText);

      if (
        nearbyIntent ||
        (restaurantIntent && !city && !foodIntent && !menuIntent)
      ) {
        setIsTyping(false);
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

      if (
        foodIntent &&
        (/\b(find|search|show|recommend|suggest)\b/.test(correctedText) ||
          correctedText.trim().split(/\s+/).length <= 2 ||
          budgetIntent ||
          Boolean(city))
      ) {
        const keyword =
          matchedDish?.name ||
          correctedText.match(
            /\b(biryani|pizza|dosa|burger|noodles|rice|paneer|chicken|idli|parotta|chapati|roti|meals|thali|sandwich|pasta|soup|salad|dessert|cake|ice cream)\b/
          )?.[0] ||
          "";

        const params = new URLSearchParams();
        if (keyword) params.set("q", keyword);
        if (city) params.set("city", city);
        if (budgetIntent) params.set("max_price", "200");

        const data = await apiRequest(`/api/dishes?${params.toString()}`);
        const results = Array.isArray(data) ? data : data.dishes || [];

        setFoods(results);
        setRestaurants([]);
        setCurrentRestaurant(null);

        addReply(
          results.length
            ? `Found ${results.length} dishes matching ${keyword || "your food request"}! 😋`
            : `I couldn't find matching dishes. Try another dish or change your filters.`
        );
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

      addReply(
        `Sorry! I couldn't complete that request. ${error.message} ðŸ’œ`
      );
    } finally {
      setIsTyping(false);
    }
  };

  const placeOrder = async () => {
    if (!cart.length) {
      alert("Please add food to your cart first!");
      return;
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

      alert(
        `Order placed successfully! ðŸŽ‰\nOrder ID: ${order.orderId}`
      );
    } catch (error) {
      alert(error.message);
    } finally {
      setOrderLoading(false);
    }
  };

  const statusLabels = {
    confirmed: "Order Confirmed! âœ“",
    preparing: "Food is being prepared ðŸ³",
    out_for_delivery: "Out for Delivery ðŸ›µ",
    delivered: "Delivered! Enjoy your meal ðŸŽ‰",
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

  return (
    <div className="twin-app">
      <aside className="sidebar">
        <div className="mascot">ðŸ§žâ€â™€ï¸</div>

        <div className="sidebar-brand">
          <h1>Twin Genie</h1>
          <p>Your Personal AI Food-Ordering Assistant âœ¨</p>
        </div>

        <nav className="side-navigation">
          {[
            ["ðŸ’¬", "New Chat"],
            ["â–£", "My Orders"],
            ["â™¡", "Favourites"],
            ["âš™", "Settings"],
          ].map(([icon, name]) => (
            <button
              key={name}
              className={
                activePage === name
                  ? "side-link selected"
                  : "side-link"
              }
              onClick={() => setActivePage(name)}
            >
              <span>{icon}</span>
              {name}
            </button>
          ))}
        </nav>

        <div className="sidebar-promo">
          <p>Smart Food. â¤ï¸</p>
          <p>Happier You.</p>
          <div className="promo-food">ðŸ”</div>
          <span>âœ¨</span>
        </div>

        <div className="sidebar-bottom">
          Made with ðŸ’œ for food lovers
        </div>
      </aside>

      <main className="chat-area">
        <header className="chat-topbar">
          <div className="online-status">
            <span className="online-dot"></span>
            Online
          </div>

          <button
            className="speak-button"
            onClick={() => alert("Voice ordering coming soon!")}
          >
            ðŸŽ™ Speak
          </button>
        </header>

        <section className="conversation">
          {activePage === "New Chat" ? (
            <>
              {chat.map((item, index) => (
                <div
                  className={`chat-row ${item.type}`}
                  key={index}
                >
                  {item.type === "genie" && (
                    <div className="mini-mascot">ðŸ§žâ€â™€ï¸</div>
                  )}

                  <div className="chat-bubble">{item.text}</div>

                  {item.type === "user" && (
                    <div className="user-avatar">ðŸ‘¤</div>
                  )}
                </div>
              ))}

              {(isTyping || locationLoading) && (
                <div className="chat-row genie">
                  <div className="mini-mascot">ðŸ§žâ€â™€ï¸</div>

                  <div className="chat-bubble">
                    {locationLoading
                      ? "Finding restaurants near your location... ðŸ“"
                      : "Twin Genie is thinking... âœ¨"}
                  </div>
                </div>
              )}

              {restaurants.length > 0 && (
                <div className="restaurant-results">
                  <h2>ðŸ“ Restaurants near you</h2>

                  {locationMode === "nearby-expanded" && (
                    <p className="results-note">
                      Expanded search: within 25 km, nearest first.
                    </p>
                  )}

                  {restaurants.map((restaurant) => (
                    <article
                      className="restaurant-card"
                      key={restaurant.id}
                    >
                      <div className="restaurant-card-info">
                        <h3>{restaurant.name}</h3>

                        <p>
                          ðŸ“ {restaurant.city}
                          {restaurant.distance_km != null &&
                            ` Â· ${Number(restaurant.distance_km).toFixed(1)} km away`}
                        </p>

                        <p>
                          â­ {restaurant.rating || "New"}
                          {restaurant.cuisine
                            ? ` Â· ${restaurant.cuisine}`
                            : ""}
                        </p>

                        <p>
                          ðŸ•’ {restaurant.delivery_time || "Delivery time varies"}
                        </p>

                        <p>
                          {restaurant.is_open ? "ðŸŸ¢ Open now" : "Closed"}
                        </p>
                      </div>

                      <button onClick={() => showMenu(restaurant)}>
                        View Menu â†’
                      </button>
                    </article>
                  ))}
                </div>
              )}

              {currentRestaurant && foods.length > 0 && (
                <div className="menu-heading">
                  <h2>ðŸ½ï¸ {currentRestaurant.name} Menu</h2>

                  <button
                    onClick={() => {
                      setCurrentRestaurant(null);
                      setFoods([]);
                    }}
                  >
                    Back to restaurants
                  </button>
                </div>
              )}

              {foods.length > 0 && (
                <div className="recommendation-grid">
                  {foods.map((food) => (
                    <article
                      className="recommendation-card"
                      key={food.id}
                    >
                      <div className="recommendation-image">
  <FoodImage name={food.name} />
  <label>
    {food.veg_type === "veg" ? "Veg" : food.veg_type === "egg" ? "Egg" : "Non-Veg"}
  </label>
</div>

<div className="recommendation-details">
  <h3>{food.name}</h3>
  <strong>{"₹"}{food.price}</strong>
  <p>Spice level: {food.spice_level ?? "--"}/5</p>
  <p>{food.prep_minutes || "--"} min preparation</p>
  <button onClick={() => addToCart(food)} disabled={cartLoading}>
    Add to Cart
  </button>
</div>
                    </article>
                  ))}
                </div>
              )}

              {!restaurants.length &&
                !foods.length &&
                !loadingFoods && (
                  <div className="suggestion-buttons">
                    <button onClick={() => showRestaurants()}>
                      ðŸ“ Nearby restaurants
                    </button>

                    <button onClick={showBudgetFoods}>
                      ðŸ’° Under â‚¹200
                    </button>

                    <button
                      onClick={() => setMessage("Find biryani")}
                    >
                      ðŸš Find biryani
                    </button>
                  </div>
                )}

              {loadingFoods && (
                <p>Loading delicious food... ðŸ½ï¸</p>
              )}
            </>
          ) : (
            <div className="page-placeholder">
              <div>âœ¨</div>
              <h2>{activePage}</h2>
              <p>
                Your {activePage.toLowerCase()} section will appear here.
              </p>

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
            ðŸŽ™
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
            âž¤
          </button>
        </form>
      </main>

      <aside className="right-sidebar">
        <section className="cart-panel">
          <h2>ðŸ›’ Your Cart ({totalItems} items)</h2>

          {cart.length === 0 ? (
            <div className="empty-cart">
              <span>ðŸ›ï¸</span>
              <p>Your cart is waiting for something delicious!</p>
            </div>
          ) : (
            <div className="cart-items">
              {cart.map((item) => (
                <div className="cart-product" key={item.id}>
                  <div className="cart-product-image">
                    <FoodImage name={item.name} />
                  </div>

                  <div className="cart-product-info">
                    <h3>{item.name}</h3>
                    <strong>â‚¹{item.price}</strong>

                    <div className="quantity-control">
                      <button
                        type="button"
                        disabled={cartLoading}
                        onClick={() => changeQuantity(item.id, -1)}
                      >
                        âˆ’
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
                    ðŸ—‘
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="cart-total">
            <strong>Total</strong>
            <strong>â‚¹{totalPrice}</strong>
          </div>

          <button
            className="place-order-button"
            onClick={placeOrder}
            disabled={
              orderLoading ||
              cartLoading ||
              cart.length === 0
            }
          >
            {orderLoading ? "Placing Order..." : "Place Order ðŸš€"}
          </button>
        </section>

        <section className="tracking-panel">
          <h2>Order Tracking</h2>

          <div className="tracking-status">
            <div className="delivery-illustration">ðŸ›µ</div>

            <div>
              <strong>
                {activeOrder
                  ? statusLabels[orderStatus] || "Order Confirmed! âœ“"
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
            Status: {activeOrder
              ? orderStatus || "Checking..."
              : "--"}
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




