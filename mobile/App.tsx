
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";

const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  "http://localhost:3000";

const COLORS = {
  primary: "#18181B",
  background: "#F5F5F5",
  white: "#FFFFFF",
  text: "#27272A",
  muted: "#71717A",
  border: "#E4E4E7",
  accent: "#D43F85",
  success: "#287A50",
  error: "#B91C1C",
};

type Meal = {
  MenuItemID: number;
  ItemName: string;
  Description: string;
  Price: number;
  Calories: number;
  Protein: number;
  Carbs: number;
  Fat: number;
  IsAvailable: number;
};

type Customer = {
  CustomerID: number;
  FirstName: string;
  LastName: string;
  Email: string;
  Phone: string;
  IsWorkoutClient: boolean | number;
};

type Account = {
  role: "customer" | "admin";
  CustomerID?: number;
  AdminID?: number;
  FirstName: string;
  LastName: string;
  Email: string;
  Phone?: string;
  IsWorkoutClient?: boolean;
};

type Session = {
  token: string;
  expiresAt: string;
  account: Account;
};

type AuthView = "login" | "register" | "admin";

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Location = {
  PickupLocationID: number;
  LocationName: string;
  Address: string;
  IsActive: number;
};

type Order = {
  OrderID: number;
  CustomerID: number;
  OrderDate: string;
  Subtotal: number;
  DiscountAmount: number;
  TotalAmount: number;
  OrderStatus: string;
  LocationName: string;
  FirstName: string;
  LastName: string;
  Quantity: number;
};

type Dashboard = {
  customers: number;
  meals: number;
  orders: number;
  revenue: number;
  weeklyTotalMeals?: number;
  weeklyTotalOrders?: number;
  weekStart?: string;
  weekEnd?: string;
  mealTallies?: {
    MenuItemID: number;
    ItemName: string;
    Quantity: number;
  }[];
};

const customerPages = [
  "Home",
  "Weekly Menu",
  "Cart",
  "Orders",
  "Account",
];

const adminPages = [
  "Overview",
  "Menu Management",
  "Manage Orders",
  "Customers",
  "Pickup Locations",
  "Meal Pricing",
];

const money = (value: number) =>
  `$${Number(value || 0).toFixed(2)}`;

async function requestAPI<T>(
  endpoint: string,
  method = "GET",
  body?: object,
  token?: string
): Promise<T> {
  const response = await fetch(API_URL + endpoint, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token
        ? { Authorization: "Bearer " + token }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(
      data.error || "Request failed.",
      response.status
    );
  }

  return data as T;
}

function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        secondary && styles.secondaryButton,
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          secondary && styles.secondaryText,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Field({
  label,
  value,
  onChangeText,
  numeric = false,
  multiline = false,
  secure = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  numeric?: boolean;
  multiline?: boolean;
  secure?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>

      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor="#A1A1AA"
        keyboardType={numeric ? "decimal-pad" : "default"}
        autoCapitalize="none"
        multiline={multiline}
        secureTextEntry={secure}
        autoCorrect={false}
        style={[
          styles.input,
          multiline && { minHeight: 90 },
        ]}
      />
    </View>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const desktop = width >= 850;

  const [mode, setMode] = useState("customer");
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const loadVersion = useRef(0);
  const actionInProgress = useRef(false);

  const [authView, setAuthView] =
    useState<AuthView>("login");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [returnToCheckout, setReturnToCheckout] = useState(false);

  const account = session?.account;
  const isCustomer = account?.role === "customer";
  const isAdmin = account?.role === "admin";
  const [page, setPage] = useState("Home");

  const [meals, setMeals] = useState<Meal[]>([]);
  const [adminMeals, setAdminMeals] = useState<Meal[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [dashboard, setDashboard] = useState<Dashboard>({
    customers: 0,
    meals: 0,
    orders: 0,
    revenue: 0,
  });

  const [cart, setCart] = useState<Record<number, number>>({});
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);

  const customerID =
    isCustomer ? account?.CustomerID ?? null : null;
  const [pickupID, setPickupID] = useState<number | null>(null);

  const [confirmation, setConfirmation] = useState<{
    OrderID: number;
    TotalAmount: number;
  } | null>(null);

  const [orderDetails, setOrderDetails] = useState<any[]>([]);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [mealName, setMealName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");

  const [locationName, setLocationName] = useState("");
  const [address, setAddress] = useState("");

  // SESSION MANAGEMENT

  const resetPrivateData = () => {
    setCustomers([]);
    setAdminMeals([]);
    setOrders([]);
    setDashboard({
      customers: 0,
      meals: 0,
      orders: 0,
      revenue: 0,
    });
    setDetailOrder(null);
    setOrderDetails([]);
    setConfirmation(null);
  };

  const clearSession = () => {
    loadVersion.current++;
    sessionRef.current = null;
    setSession(null);
    setMode("customer");
    setPage("Home");
    setAuthView("login");
    setReturnToCheckout(false);
    setPassword("");
    setConfirmPassword("");
    setEmail("");
    setFirstName("");
    setLastName("");
    setPhone("");
    setCart({});
    setPickupID(null);
    setMessage("");
    setError("");
    setLoading(false);
    resetPrivateData();
  };

  async function api<T>(
    endpoint: string,
    method = "GET",
    body?: object
  ): Promise<T> {
    const token = sessionRef.current?.token;

    try {
      return await requestAPI<T>(
        endpoint,
        method,
        body,
        token
      );
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        token &&
        sessionRef.current?.token === token
      ) {
        clearSession();
        setPage("Account");
        throw new Error("Your session expired. Please sign in again.");
      }

      throw err;
    }
  }

  // LOAD DATABASE RECORDS

  const loadData = async () => {
    const activeSession = sessionRef.current;
    const token = activeSession?.token;
    const version = ++loadVersion.current;

    const isCurrent = () =>
      loadVersion.current === version &&
      sessionRef.current?.token === token;

    setLoading(true);
    setError("");

    try {
      const [menuData, locationData] = await Promise.all([
        requestAPI<Meal[]>("/api/menu"),
        requestAPI<Location[]>("/api/pickup-locations"),
      ]);

      if (!isCurrent()) return;

      setMeals(menuData);
      setLocations(locationData);

      setPickupID(previous =>
        locationData.some(
          location => location.PickupLocationID === previous
        )
          ? previous
          : null
      );

      setConnected(true);

      if (!activeSession) return;

      const profile = await requestAPI<{ account: Account }>(
        "/api/auth/me",
        "GET",
        undefined,
        token
      );

      if (!isCurrent()) return;

      const refreshed = {
        ...activeSession,
        account: profile.account,
      };

      sessionRef.current = refreshed;
      setSession(refreshed);

      if (profile.account.role === "admin") {
        const [
          menu,
          customerList,
          orderList,
          dashboardData,
        ] = await Promise.all([
          requestAPI<Meal[]>(
            "/api/admin/menu", "GET", undefined, token
          ),
          requestAPI<Customer[]>(
            "/api/customers", "GET", undefined, token
          ),
          requestAPI<Order[]>(
            "/api/orders", "GET", undefined, token
          ),
          requestAPI<Dashboard>(
            "/api/admin/dashboard", "GET", undefined, token
          ),
        ]);

        if (!isCurrent()) return;

        setAdminMeals(menu);
        setCustomers(customerList);
        setOrders(orderList);
        setDashboard(dashboardData);
      } else {
        const personalOrders = await requestAPI<Order[]>(
          "/api/orders",
          "GET",
          undefined,
          token
        );

        if (!isCurrent()) return;

        setOrders(personalOrders);
        setCustomers([]);
        setAdminMeals([]);
      }
    } catch (err) {
      if (!isCurrent()) return;

      if (
        err instanceof ApiError &&
        err.status === 401 &&
        token
      ) {
        clearSession();
        setPage("Account");
        setError("Your session expired. Please sign in again.");
      } else {
        setConnected(false);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to connect to the API."
        );
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const navigate = (destination: string) => {
    setMessage("");
    setError("");

    if (
      adminPages.includes(destination) &&
      sessionRef.current?.account.role !== "admin"
    ) {
      setAuthView("admin");
      setPage("Account");
      return;
    }

    if (
      destination === "Checkout" &&
      sessionRef.current?.account.role !== "customer"
    ) {
      setReturnToCheckout(true);
      setAuthView("login");
      setPage("Account");
      return;
    }

    setPage(destination);

    if (destination === "Checkout") {
      loadData();
    }
  };

  const switchMode = (destination: string) => {
    if (sessionRef.current) return;

    setPassword("");
    setConfirmPassword("");
    setReturnToCheckout(false);

    if (destination === "admin") {
      setAuthView("admin");
      navigate("Account");
    } else {
      setAuthView("login");
      navigate("Home");
    }
  };

  const perform = async (action: () => Promise<void>) => {
    if (actionInProgress.current) return;

    actionInProgress.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  };

  // SIGN IN AND REGISTRATION

  const authenticate = () => {
    const normalizedEmail = email.trim().toLowerCase();

    if (
      normalizedEmail.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      setError("Enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Enter your password.");
      return;
    }

    if (authView === "register") {
      if (
        !firstName.trim() ||
        !lastName.trim() ||
        firstName.trim().length > 50 ||
        lastName.trim().length > 50
      ) {
        setError("Enter valid first and last names.");
        return;
      }

      const digits = phone.replace(/\D/g, "");

      if (
        digits.length < 10 ||
        digits.length > 15 ||
        phone.length > 20 ||
        !/^[0-9()+\-.\s]+$/.test(phone)
      ) {
        setError("Enter a valid phone number.");
        return;
      }

      if (password.length < 12 || password.length > 128) {
        setError("Use a password between 12 and 128 characters.");
        return;
      }

      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    perform(async () => {
      const endpoint =
        authView === "register"
          ? "/api/auth/register"
          : authView === "admin"
            ? "/api/auth/admin/login"
            : "/api/auth/login";

      const credentials =
        authView === "register"
          ? {
              FirstName: firstName.trim(),
              LastName: lastName.trim(),
              Email: normalizedEmail,
              Phone: phone.trim(),
              Password: password,
            }
          : {
              Email: normalizedEmail,
              Password: password,
            };

      const result = await requestAPI<Session>(
        endpoint,
        "POST",
        credentials
      );

      if (
        !result.token ||
        !result.account ||
        result.account.role !==
          (authView === "admin" ? "admin" : "customer")
      ) {
        throw new Error("Invalid authentication response.");
      }

      resetPrivateData();

      sessionRef.current = result;
      setSession(result);
      setPassword("");
      setConfirmPassword("");
      setEmail("");
      setFirstName("");
      setLastName("");
      setPhone("");

      if (result.account.role === "admin") {
        setCart({});
        setPickupID(null);
        setMode("admin");
        setPage("Overview");
      } else {
        setMode("customer");
        setPage(returnToCheckout ? "Checkout" : "Account");
      }

      setReturnToCheckout(false);
      await loadData();
    });
  };

  const signOut = () => {
    perform(async () => {
      const token = sessionRef.current?.token;

      try {
        if (token) {
          await requestAPI(
            "/api/auth/logout",
            "POST",
            undefined,
            token
          );
        }
      } finally {
        clearSession();
      }
    });
  };

  const toggleWorkoutClient = (customer: Customer) => {
    perform(async () => {
      const result = await api<{
        customer: Customer;
        message: string;
      }>(
        "/api/admin/customers/" +
          customer.CustomerID +
          "/workout-client",
        "PATCH",
        {
          IsWorkoutClient: !Boolean(customer.IsWorkoutClient),
        }
      );

      setCustomers(previous =>
        previous.map(item =>
          item.CustomerID === customer.CustomerID
            ? result.customer
            : item
        )
      );

      setMessage(result.message);
    });
  };

  // SHOPPING CART

  const updateQuantity = (id: number, change: number) => {
    const meal = meals.find(m => m.MenuItemID === id);

    if (change > 0 && !meal) {
      setError("This meal is no longer available.");
      return;
    }

    setCart(previous => ({
      ...previous,
      [id]: Math.min(
        100,
        Math.max(0, (previous[id] || 0) + change)
      ),
    }));
  };

  const cartItems = Object.entries(cart)
    .filter(([, quantity]) => quantity > 0)
    .map(([id, quantity]) => ({
      MenuItemID: Number(id),
      Quantity: quantity,
    }));

  const cartCount = cartItems.reduce(
    (sum, item) => sum + item.Quantity,
    0
  );

  const pricePerMeal = cartCount >= 10 ? 11 : 12;
  const subtotal = cartCount * 12;
  const discountAmount = cartCount >= 10 ? cartCount : 0;
  const tierSubtotal = cartCount * pricePerMeal;

  const workoutSavings =
    isCustomer && account?.IsWorkoutClient
      ? Math.round(tierSubtotal * 100 * 0.10) / 100
      : 0;

  const total =
    Math.round(tierSubtotal * 100 - workoutSavings * 100) / 100;

  const customerOrders = orders.filter(
    order => order.CustomerID === customerID
  );

  // CREATE ORDER

  const placeOrder = () => {
    if (cartCount < 3) {
      setError("A minimum of 3 meals is required.");
      return;
    }

    if (!customerID) {
      setReturnToCheckout(true);
      setAuthView("login");
      navigate("Account");
      return;
    }

    if (!pickupID) {
      setError("Select a pickup location.");
      return;
    }

    if (
      cartItems.some(item =>
        !meals.some(m => m.MenuItemID === item.MenuItemID)
      )
    ) {
      setError("Remove unavailable meals from your cart.");
      return;
    }

    perform(async () => {
      const result = await api<{
        OrderID: number;
        TotalAmount: number;
      }>("/api/orders", "POST", {
        PickupLocationID: pickupID,
        items: cartItems,
      });

      setConfirmation(result);
      setCart({});
      setPage("Confirmation");

      await loadData();
    });
  };

  // CREATE MEAL

  const createMeal = () => {
    if (!mealName.trim()) {
      setError("Meal name is required.");
      return;
    }



    const nutrition = [calories, protein, carbs, fat];

    if (
      nutrition.some(value =>
        !Number.isInteger(Number(value)) ||
        Number(value) < 0
      )
    ) {
      setError("Nutrition values must be nonnegative integers.");
      return;
    }

    perform(async () => {
      await api("/api/menu", "POST", {
        ItemName: mealName.trim(),
        Description: description.trim(),
        Price: 12,
        Calories: Number(calories),
        Protein: Number(protein),
        Carbs: Number(carbs),
        Fat: Number(fat),
      });

      setMealName("");
      setDescription("");
      setPrice("");
      setCalories("");
      setProtein("");
      setCarbs("");
      setFat("");

      await loadData();
      setMessage("Meal saved to the database.");
    });
  };

  const toggleMeal = (meal: Meal) => {
    perform(async () => {
      await api(
        `/api/menu/${meal.MenuItemID}/availability`,
        "PATCH",
        {
          IsAvailable: meal.IsAvailable ? 0 : 1,
        }
      );

      await loadData();
      setMessage("Meal availability updated.");
    });
  };

  // CREATE PICKUP LOCATION

  const createLocation = () => {
    if (!locationName.trim() || !address.trim()) {
      setError("Location name and address are required.");
      return;
    }

    perform(async () => {
      await api("/api/pickup-locations", "POST", {
        LocationName: locationName.trim(),
        Address: address.trim(),
      });

      setLocationName("");
      setAddress("");

      await loadData();
      setMessage("Pickup location saved.");
    });
  };

  // ORDER STATUS

  const updateOrderStatus = (id: number, status: string) => {
    perform(async () => {
      await api(`/api/orders/${id}/status`, "PATCH", {
        OrderStatus: status,
      });

      await loadData();
      setMessage("Order status updated.");
    });
  };

  const viewOrder = (order: Order) => {
    perform(async () => {
      const items = await api<any[]>(
        `/api/orders/${order.OrderID}/items`
      );

      setDetailOrder(order);
      setOrderDetails(items);
      navigate("Order Details");
    });
  };

  // REUSABLE MEAL CARD

  const renderMeal = (meal: Meal) => (
    <View
      key={meal.MenuItemID}
      style={[
        styles.card,
        { width: desktop ? "31.5%" : "100%" },
      ]}
    >
      <View style={styles.mealImage}>
        <Text style={styles.eyebrow}>MEAL PREP</Text>
        <Text style={styles.muted}>Meal photography</Text>
      </View>

      <Text style={styles.cardTitle}>{meal.ItemName}</Text>

      <Text style={styles.muted}>
        {meal.Calories} CAL · {meal.Protein}G PROTEIN
      </Text>

      <Text style={styles.price}>$12.00 / meal</Text>

      <View style={styles.row}>
        <Button
          title="Details"
          secondary
          onPress={() => {
            setSelectedMeal(meal);
            navigate("Meal Details");
          }}
        />

        <Button
          title="+ Add"
          onPress={() => {
            updateQuantity(meal.MenuItemID, 1);
            setMessage("Meal added to cart.");
          }}
        />
      </View>
    </View>
  );

  // ORDER SUMMARY

  const renderSummary = () => (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Order Summary</Text>

      <View style={styles.row}>
        <Text style={styles.muted}>Total Meals</Text>
        <Text style={styles.body}>{cartCount}</Text>
      </View>

      <View style={styles.row}>
        <Text style={styles.muted}>Price Per Meal</Text>
        <Text style={styles.body}>{money(pricePerMeal)}</Text>
      </View>

      <View style={styles.row}>
        <Text style={styles.muted}>Standard Price Subtotal</Text>
        <Text style={styles.body}>{money(subtotal)}</Text>
      </View>

      <View style={styles.row}>
        <Text style={styles.muted}>Bulk Savings</Text>
        <Text style={styles.success}>
          -{money(discountAmount)}
        </Text>
      </View>

      {isCustomer && !!account?.IsWorkoutClient && (
        <View style={styles.row}>
          <Text style={styles.muted}>
            Workout Client Discount (10%)
          </Text>
          <Text style={styles.success}>
            -{money(workoutSavings)}
          </Text>
        </View>
      )}

      {cartCount < 3 && (
        <Text style={styles.error}>
          Add {3 - cartCount} more meal(s) to checkout.
        </Text>
      )}

      {cartCount >= 3 && cartCount < 10 && (
        <Text style={styles.muted}>
          Add {10 - cartCount} more meal(s) to unlock $11 pricing.
        </Text>
      )}

      {cartCount >= 10 && (
        <Text style={styles.success}>
          Bulk pricing unlocked!
        </Text>
      )}

      <View style={styles.divider} />

      <View style={styles.row}>
        <Text style={styles.cardTitle}>Total</Text>
        <Text style={styles.price}>{money(total)}</Text>
      </View>
    </View>
  );

  const renderOrder = (order: Order, admin = false) => (
    <View key={order.OrderID} style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>
          Order #{order.OrderID}
        </Text>

        <Text style={styles.status}>
          {order.OrderStatus}
        </Text>
      </View>

      {admin && (
        <Text style={styles.body}>
          {order.FirstName} {order.LastName}
        </Text>
      )}

      <Text style={styles.muted}>
        {order.OrderDate}
      </Text>

      <Text style={styles.muted}>
        Pickup: {order.LocationName}
      </Text>

      <Text style={styles.body}>
        {order.Quantity} meals
      </Text>

      <Text style={styles.price}>
        {money(order.TotalAmount)}
      </Text>

      <Button
        title="View Order Details"
        secondary
        disabled={busy}
        onPress={() => viewOrder(order)}
      />

      {admin && (
        <View style={styles.grid}>
          {[
            "Received",
            "Preparing",
            "Ready",
            "Completed",
            "Cancelled",
          ].map(status => (
            <Button
              key={status}
              title={status}
              secondary={order.OrderStatus !== status}
              disabled={busy}
              onPress={() =>
                updateOrderStatus(order.OrderID, status)
              }
            />
          ))}
        </View>
      )}
    </View>
  );

  // APPLICATION SCREENS

  const renderPage = () => {
    if (adminPages.includes(page) && !isAdmin) {
      return null;
    }

    if (page === "Checkout" && !isCustomer) {
      return null;
    }

    switch (page) {
      case "Home":
        return (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroEyebrow}>
                FRESH. BALANCED. READY.
              </Text>

              <Text style={styles.heroTitle}>
                Fresh Meals for a Better You.
              </Text>

              <Text style={styles.heroDescription}>
                Healthy meals designed for your busy lifestyle.
              </Text>

              <Button
                title="Explore Weekly Menu"
                secondary
                onPress={() => navigate("Weekly Menu")}
              />
            </View>

            <Text style={styles.heading}>
              This Week's Menu
            </Text>

            {!meals.length && (
              <Text style={styles.muted}>
                No available meals.
              </Text>
            )}

            <View style={styles.grid}>
              {meals.slice(0, 3).map(renderMeal)}
            </View>

            <View style={styles.notice}>
              <Text style={styles.cardTitle}>
                More Meals. More Savings.
              </Text>

              <Text style={styles.body}>
  Minimum order: 3 meals
</Text>
<Text style={styles.body}>
  3-9 meals: $12 per meal
</Text>
<Text style={styles.success}>
  10+ meals: $11 per meal
</Text>

              <Button
                title="How It Works"
                secondary
                onPress={() => navigate("How It Works")}
              />
            </View>
          </>
        );

      case "How It Works":
        return (
          <>
            <Text style={styles.heading}>How It Works</Text>

            {[
              ["01", "Choose your meals",
                "Browse the weekly menu and nutrition information."],
              ["02", "Build your order",
                "Select quantities and receive eligible discounts."],
              ["03", "Select pickup",
                "Choose an available pickup location."],
              ["04", "Heat and enjoy",
                "Follow the meal-specific preparation instructions."],
            ].map(([number, title, text]) => (
              <View key={number} style={styles.card}>
                <Text style={styles.eyebrow}>STEP {number}</Text>
                <Text style={styles.cardTitle}>{title}</Text>
                <Text style={styles.body}>{text}</Text>
              </View>
            ))}

            <Button
              title="Start Shopping"
              onPress={() => navigate("Weekly Menu")}
            />
          </>
        );

      case "Weekly Menu":
        return (
          <>
            <Text style={styles.heading}>Weekly Menu</Text>

            <Text style={styles.muted}>
              Fresh meals, balanced nutrition, simple ordering.
            </Text>

            <View style={styles.grid}>
              {meals.map(renderMeal)}
            </View>

            {!meals.length && (
              <Text style={styles.muted}>
                No available meals.
              </Text>
            )}
          </>
        );

      case "Meal Details":
        if (!selectedMeal) return null;

        return (
          <>
            <Button
              title="Back to Menu"
              secondary
              onPress={() => navigate("Weekly Menu")}
            />

            <View style={[styles.mealImage, { height: 200 }]}>
              <Text style={styles.eyebrow}>MEAL PREP</Text>
              <Text style={styles.muted}>Meal photography</Text>
            </View>

            <Text style={styles.heading}>
              {selectedMeal.ItemName}
            </Text>

            <Text style={styles.price}>
              $12.00 / meal
            </Text>

            <Text style={styles.body}>
              {selectedMeal.Description}
            </Text>

            <View style={styles.grid}>
              {[
                ["Calories", selectedMeal.Calories],
                ["Protein", `${selectedMeal.Protein}g`],
                ["Carbs", `${selectedMeal.Carbs}g`],
                ["Fat", `${selectedMeal.Fat}g`],
              ].map(([label, value]) => (
                <View key={label} style={styles.metric}>
                  <Text style={styles.price}>{value}</Text>
                  <Text style={styles.muted}>{label}</Text>
                </View>
              ))}
            </View>

            <Button
              title="Add to Cart"
              disabled={
                !meals.some(
                  m => m.MenuItemID === selectedMeal.MenuItemID
                )
              }
              onPress={() => {
                updateQuantity(selectedMeal.MenuItemID, 1);
                navigate("Cart");
              }}
            />
          </>
        );

      case "Cart":
        return (
          <>
            <Text style={styles.heading}>Your Cart</Text>

            {!cartCount && (
              <Text style={styles.muted}>Your cart is empty.</Text>
            )}

            {cartItems.map(item => {
              const meal = meals.find(
                m => m.MenuItemID === item.MenuItemID
              );

              const available = meals.some(
                m => m.MenuItemID === item.MenuItemID
              );

              return (
                <View
                  key={item.MenuItemID}
                  style={styles.card}
                >
                  <Text style={styles.cardTitle}>
                    {meal?.ItemName || "Unavailable meal"}
                  </Text>

                  {!available && (
                    <Text style={styles.error}>
                      Remove this unavailable meal.
                    </Text>
                  )}

                  <Text style={styles.price}>
                    {money(pricePerMeal * item.Quantity)}
                  </Text>

                  <View style={styles.quantityRow}>
                    <Button
                      title="-"
                      secondary
                      onPress={() =>
                        updateQuantity(item.MenuItemID, -1)
                      }
                    />

                    <Text style={styles.body}>
                      {item.Quantity}
                    </Text>

                    <Button
                      title="+"
                      secondary
                      disabled={!available || item.Quantity >= 100}
                      onPress={() =>
                        updateQuantity(item.MenuItemID, 1)
                      }
                    />

                    <Button
                      title="Remove"
                      secondary
                      onPress={() =>
                        setCart(previous => ({
                          ...previous,
                          [item.MenuItemID]: 0,
                        }))
                      }
                    />
                  </View>
                </View>
              );
            })}

            {renderSummary()}

            <Button
              title="Proceed to Checkout"
              disabled={cartCount < 3 || !connected}
              onPress={() => navigate("Checkout")}
            />

            <Button
              title="Continue Shopping"
              secondary
              onPress={() => navigate("Weekly Menu")}
            />
          </>
        );

      case "Checkout":
        return (
          <>
            <Text style={styles.heading}>Checkout</Text>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Ordering as
              </Text>
              <Text style={styles.body}>
                {account?.FirstName} {account?.LastName}
              </Text>
              <Text style={styles.muted}>
                {account?.Email}
              </Text>
            </View>

            {!!account?.IsWorkoutClient && (
              <View style={styles.notice}>
                <Text style={styles.success}>
                  Your workout client discount has been applied.
                </Text>
              </View>
            )}

            <Text style={styles.label}>Pickup Location</Text>

            {locations.map(location => (
              <View
                key={location.PickupLocationID}
                style={styles.card}
              >
                <Text style={styles.cardTitle}>
                  {location.LocationName}
                </Text>

                <Text style={styles.muted}>
                  {location.Address}
                </Text>

                <Button
                  title={
                    pickupID === location.PickupLocationID
                      ? "Selected"
                      : "Select Location"
                  }
                  secondary={
                    pickupID !== location.PickupLocationID
                  }
                  onPress={() =>
                    setPickupID(location.PickupLocationID)
                  }
                />
              </View>
            ))}

            <View style={styles.notice}>
              <Text style={styles.cardTitle}>Demo Payment</Text>
              <Text style={styles.body}>
                No real payment will be collected.
                Your order will be saved to the database.
              </Text>
            </View>

            {renderSummary()}

            <Button
              title={busy ? "Saving Order..." : "Place Order"}
              disabled={busy || loading || !connected || cartCount < 3 || !pickupID || !isCustomer}
              onPress={placeOrder}
            />
          </>
        );

      case "Confirmation":
        return (
          <View style={styles.card}>
            <Text style={styles.success}>
              ORDER SUCCESSFULLY SAVED
            </Text>

            <Text style={styles.heading}>
              Order Confirmed!
            </Text>

            <Text style={styles.body}>
              Order #{confirmation?.OrderID}
            </Text>

            <Text style={styles.price}>
              {money(confirmation?.TotalAmount || 0)}
            </Text>

            <Text style={styles.muted}>
              Your order has been recorded in SQLite.
            </Text>

            <Button
              title="View Order History"
              onPress={() => navigate("Orders")}
            />
          </View>
        );

      case "Orders":
        return (
          <>
            <Text style={styles.heading}>Order History</Text>

            {!customerID && (
              <>
                <Text style={styles.muted}>
                  Sign in to view your order history.
                </Text>

                <Button
                  title="Sign In"
                  onPress={() => navigate("Account")}
                />
              </>
            )}

            {!!customerID && !customerOrders.length && (
              <Text style={styles.muted}>No orders yet.</Text>
            )}

            {customerOrders.map(order =>
              renderOrder(order)
            )}
          </>
        );

      case "Order Details":
        return (
          <>
            <Text style={styles.heading}>
              Order #{detailOrder?.OrderID}
            </Text>

            {orderDetails.map(item => (
              <View key={item.OrderItemID} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {item.ItemName}
                </Text>

                <Text style={styles.body}>
                  Quantity: {item.Quantity}
                </Text>

                <Text style={styles.body}>
                  Price at purchase: {money(item.PriceAtPurchase)}
                </Text>

                <Text style={styles.price}>
                  {money(item.PriceAtPurchase * item.Quantity)}
                </Text>
              </View>
            ))}

            <Button
              title="Back to Orders"
              secondary
              onPress={() =>
                navigate(
                  mode === "admin" ? "Manage Orders" : "Orders"
                )
              }
            />
          </>
        );

      case "Account":
        if (account) {
          return (
            <>
              <Text style={styles.heading}>My Account</Text>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {account.FirstName} {account.LastName}
                </Text>

                <Text style={styles.body}>{account.Email}</Text>

                {!!account.Phone && (
                  <Text style={styles.muted}>{account.Phone}</Text>
                )}

                {isCustomer && !!account.IsWorkoutClient && (
                  <Text style={styles.success}>
                    Workout client - 10% discount
                  </Text>
                )}

                {isAdmin && (
                  <Text style={styles.success}>
                    Administrator
                  </Text>
                )}
              </View>

              {isCustomer && (
                <Button
                  title="My Orders"
                  onPress={() => navigate("Orders")}
                />
              )}

              {isCustomer && cartCount >= 3 && (
                <Button
                  title="Continue to Checkout"
                  onPress={() => navigate("Checkout")}
                />
              )}

              <Button
                title="Sign Out"
                secondary
                disabled={busy || loading}
                onPress={signOut}
              />
            </>
          );
        }

        return (
          <>
            <Text style={styles.heading}>
              {authView === "register"
                ? "Create Account"
                : authView === "admin"
                  ? "Administrator Sign In"
                  : "Welcome Back"}
            </Text>

            <View style={styles.card}>
              {authView === "register" && (
                <>
                  <Field
                    label="First Name"
                    value={firstName}
                    onChangeText={setFirstName}
                  />

                  <Field
                    label="Last Name"
                    value={lastName}
                    onChangeText={setLastName}
                  />

                  <Field
                    label="Phone Number"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </>
              )}

              <Field
                label="Email Address"
                value={email}
                onChangeText={setEmail}
              />

              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                secure
              />

              {authView === "register" && (
                <>
                  <Text style={styles.muted}>
                    Passwords must contain at least 12 characters.
                  </Text>

                  <Field
                    label="Confirm Password"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secure
                  />
                </>
              )}

              <Button
                title={
                  busy
                    ? "Please wait..."
                    : authView === "register"
                      ? "Create Account"
                      : "Sign In"
                }
                disabled={busy || loading || !connected}
                onPress={authenticate}
              />

              <Button
                title={
                  authView === "login"
                    ? "Create an Account"
                    : "Customer Sign In"
                }
                secondary
                disabled={busy}
                onPress={() => {
                  setError("");
                  setPassword("");
                  setConfirmPassword("");
                  setAuthView(
                    authView === "login" ? "register" : "login"
                  );
                }}
              />

              {authView !== "admin" && (
                <Button
                  title="Administrator Sign In"
                  secondary
                  disabled={busy}
                  onPress={() => {
                    setError("");
                    setPassword("");
                    setConfirmPassword("");
                    setAuthView("admin");
                  }}
                />
              )}
            </View>
          </>
        );

      // ADMIN DASHBOARD

      case "Overview":
        return (
          <>
            <Text style={styles.eyebrow}>
              BUSINESS MANAGEMENT
            </Text>

            <Text style={styles.heading}>
              Dashboard Overview
            </Text>

            <View style={styles.grid}>
              {[
                ["Customers", dashboard.customers],
                ["Menu Items", dashboard.meals],
                ["Total Orders", dashboard.orders],
                ["Order Value", money(dashboard.revenue)],
              ].map(([label, value]) => (
                <View key={label} style={styles.metric}>
                  <Text style={styles.muted}>{label}</Text>
                  <Text style={styles.metricValue}>{value}</Text>
                </View>
              ))}
            </View>

            <Text style={styles.heading}>
              Weekly Meal Tallies
            </Text>

            <View style={styles.card}>
              <Text style={styles.muted}>
                {dashboard.weekStart || "Loading"} through{" "}
                {dashboard.weekEnd || "Loading"}
              </Text>

              <View style={styles.grid}>
                <View style={styles.metric}>
                  <Text style={styles.muted}>
                    Total Meals This Week
                  </Text>
                  <Text style={styles.metricValue}>
                    {dashboard.weeklyTotalMeals || 0}
                  </Text>
                </View>

                <View style={styles.metric}>
                  <Text style={styles.muted}>
                    Weekly Orders
                  </Text>
                  <Text style={styles.metricValue}>
                    {dashboard.weeklyTotalOrders || 0}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <Text style={styles.cardTitle}>
                Individual Meal Quantities
              </Text>

              {!(dashboard.mealTallies || []).length && (
                <Text style={styles.muted}>
                  No meals ordered this week.
                </Text>
              )}

              {(dashboard.mealTallies || []).map(meal => (
                <View
                  key={meal.MenuItemID}
                  style={styles.row}
                >
                  <Text style={styles.body}>
                    {meal.ItemName}
                  </Text>
                  <Text style={styles.cardTitle}>
                    {meal.Quantity}
                  </Text>
                </View>
              ))}

              <View style={styles.divider} />

              <View style={styles.row}>
                <Text style={styles.cardTitle}>
                  Total Meals
                </Text>
                <Text style={styles.price}>
                  {dashboard.weeklyTotalMeals || 0}
                </Text>
              </View>

              <Text style={styles.muted}>
                Cancelled orders are excluded.
              </Text>
            </View>

            <Text style={styles.heading}>Recent Orders</Text>

            {orders.slice(0, 5).map(order =>
              renderOrder(order, true)
            )}
          </>
        );

      case "Menu Management":
        return (
          <>
            <Text style={styles.heading}>Menu Management</Text>

            {adminMeals.map(meal => (
              <View key={meal.MenuItemID} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {meal.ItemName}
                </Text>

                <Text style={styles.price}>
                  $12.00 / meal
                </Text>

                <Text style={styles.muted}>
                  {meal.IsAvailable ? "Available" : "Unavailable"}
                </Text>

                <Button
                  title={
                    meal.IsAvailable
                      ? "Mark Unavailable"
                      : "Make Available"
                  }
                  secondary
                  disabled={busy}
                  onPress={() => toggleMeal(meal)}
                />
              </View>
            ))}

            <Text style={styles.heading}>Add New Meal</Text>

            <Field
              label="Meal Name"
              value={mealName}
              onChangeText={setMealName}
            />

            <Field
              label="Description"
              value={description}
              onChangeText={setDescription}
              multiline
            />

            <Field
              label="Calories"
              value={calories}
              onChangeText={setCalories}
              numeric
            />

            <Field
              label="Protein"
              value={protein}
              onChangeText={setProtein}
              numeric
            />

            <Field
              label="Carbohydrates"
              value={carbs}
              onChangeText={setCarbs}
              numeric
            />

            <Field
              label="Fat"
              value={fat}
              onChangeText={setFat}
              numeric
            />

            <Button
              title="Save Meal"
              disabled={busy || !connected}
              onPress={createMeal}
            />
          </>
        );

      case "Manage Orders":
        return (
          <>
            <Text style={styles.heading}>Manage Orders</Text>

            {orders.map(order =>
              renderOrder(order, true)
            )}
          </>
        );

      case "Customers":
        return (
          <>
            <Text style={styles.heading}>Customers</Text>

            {customers.map(customer => (
              <View key={customer.CustomerID} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {customer.FirstName} {customer.LastName}
                </Text>

                <Text style={styles.body}>{customer.Email}</Text>
                <Text style={styles.muted}>{customer.Phone}</Text>

                <Text style={styles.muted}>
                  Customer ID: {customer.CustomerID}
                </Text>

                <Text style={
                  customer.IsWorkoutClient
                    ? styles.success
                    : styles.muted
                }>
                  {customer.IsWorkoutClient
                    ? "Workout Client - 10% Discount"
                    : "Regular Customer"}
                </Text>

                <Button
                  title={
                    customer.IsWorkoutClient
                      ? "Remove Workout Client Discount"
                      : "Enable Workout Client Discount"
                  }
                  secondary={!!customer.IsWorkoutClient}
                  disabled={busy || loading}
                  onPress={() => toggleWorkoutClient(customer)}
                />
              </View>
            ))}
          </>
        );

      case "Pickup Locations":
        return (
          <>
            <Text style={styles.heading}>Pickup Locations</Text>

            {locations.map(location => (
              <View
                key={location.PickupLocationID}
                style={styles.card}
              >
                <Text style={styles.cardTitle}>
                  {location.LocationName}
                </Text>

                <Text style={styles.body}>
                  {location.Address}
                </Text>
              </View>
            ))}

            <Text style={styles.heading}>Add Location</Text>

            <Field
              label="Location Name"
              value={locationName}
              onChangeText={setLocationName}
            />

            <Field
              label="Address"
              value={address}
              onChangeText={setAddress}
            />

            <Button
              title="Save Location"
              disabled={busy || !connected}
              onPress={createLocation}
            />
          </>
        );

      case "Meal Pricing":
        return (
          <>
            <Text style={styles.heading}>Meal Pricing</Text>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Minimum Order
              </Text>
              <Text style={styles.price}>3 Meals</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Standard Pricing
              </Text>
              <Text style={styles.price}>$12.00</Text>
              <Text style={styles.body}>
                Orders of 3 through 9 meals
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Bulk Pricing
              </Text>
              <Text style={styles.price}>$11.00</Text>
              <Text style={styles.body}>
                Orders of 10 or more meals
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Workout Client Discount
              </Text>

              <Text style={styles.price}>10% Off</Text>

              <Text style={styles.body}>
                Automatically applied after quantity-based pricing
                for eligible workout clients.
              </Text>
            </View>

            <View style={styles.notice}>
              <Text style={styles.body}>
                Pricing is automatically calculated based
                on the total number of meals ordered.
              </Text>
            </View>
          </>
        );

      default:
        return null;
    }
  };

  const navigation =
    mode === "customer" ? customerPages : adminPages;

  const renderNavigation = () =>
    navigation.map(item => (
      <TouchableOpacity
        accessibilityRole="button"
        key={item}
        disabled={busy}
        onPress={() => navigate(item)}
        style={[
          desktop ? styles.navItem : styles.mobileNavItem,
          page === item && styles.activeNav,
        ]}
      >
        <Text style={styles.navText}>
          {item === "Weekly Menu" && !desktop
            ? "Menu"
            : item}
          {item === "Cart" ? ` (${cartCount})` : ""}
        </Text>
      </TouchableOpacity>
    ));

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>MEAL PREP</Text>
            <Text style={styles.logoSubtitle}>M O B I L E</Text>
          </View>

          <View style={styles.headerButtons}>
            {account ? (
              <>
                <Text style={styles.label}>
                  {account.FirstName}
                  {isAdmin ? " (Admin)" : ""}
                </Text>

                <Button
                  title="Sign Out"
                  secondary
                  disabled={busy || loading}
                  onPress={signOut}
                />
              </>
            ) : (
              <>
                <Button
                  title="Customer"
                  secondary
                  disabled={busy}
                  onPress={() => switchMode("customer")}
                />

                <Button
                  title="Admin Login"
                  disabled={busy}
                  onPress={() => switchMode("admin")}
                />
              </>
            )}
          </View>
        </View>

        <View style={styles.connectionBar}>
          <Text
            style={connected ? styles.success : styles.muted}
          >
            {loading
              ? "Connecting..."
              : connected
                ? "● Database Connected"
                : "● Database Disconnected"}
          </Text>

          <TouchableOpacity
            disabled={loading || busy}
            onPress={loadData}
          >
            <Text style={styles.label}>Refresh</Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.shell,
            { flexDirection: desktop ? "row" : "column" },
          ]}
        >
          {desktop && (
            <View style={styles.sidebar}>
              <Text style={styles.eyebrow}>
                {mode === "customer"
                  ? "CUSTOMER APP"
                  : "BUSINESS OWNER"}
              </Text>

              {renderNavigation()}
            </View>
          )}

          <ScrollView
            key={`${mode}-${page}`}
            style={styles.main}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {loading && (
              <ActivityIndicator
                size="large"
                color={COLORS.primary}
              />
            )}

            {!!error && (
              <View style={styles.errorBox}>
                <Text style={styles.error}>{error}</Text>

                {!connected && (
                  <>
                    <Text style={styles.muted}>{API_URL}</Text>
                    <Button
                      title="Retry Connection"
                      onPress={loadData}
                    />
                  </>
                )}
              </View>
            )}

            {!!message && (
              <View style={styles.notice}>
                <Text style={styles.success}>{message}</Text>
              </View>
            )}

            {busy && (
              <ActivityIndicator color={COLORS.primary} />
            )}

            {renderPage()}
          </ScrollView>

          {!desktop && (
            <View style={styles.mobileNav}>
              {mode === "customer" ? (
                <View style={styles.mobileNavRow}>
                  {renderNavigation()}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                >
                  {renderNavigation()}
                </ScrollView>
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// DESIGN SYSTEM

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  header: {
    backgroundColor: COLORS.primary,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },

  logo: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: 1,
  },

  logoSubtitle: {
    color: "#A1A1AA",
    fontSize: 10,
    letterSpacing: 3,
    marginTop: 3,
  },

  headerButtons: {
    flexDirection: "row",
    gap: 6,
  },

  connectionBar: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  shell: {
    flex: 1,
    width: "100%",
    maxWidth: 1450,
    alignSelf: "center",
    padding: 10,
    gap: 12,
  },

  sidebar: {
    width: 220,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 14,
    alignSelf: "flex-start",
    gap: 5,
  },

  navItem: {
    padding: 13,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
    borderRadius: 4,
  },

  activeNav: {
    backgroundColor: "#F4F4F5",
    borderLeftColor: COLORS.accent,
  },

  navText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.text,
    textAlign: "center",
  },

  mobileNav: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 4,
  },

  mobileNavRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  mobileNavItem: {
    flexGrow: 1,
    minHeight: 48,
    paddingHorizontal: 6,
    paddingVertical: 12,
    borderLeftWidth: 2,
    borderLeftColor: "transparent",
    justifyContent: "center",
  },

  main: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  content: {
    padding: 16,
    paddingBottom: 35,
    gap: 16,
  },

  hero: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    padding: 24,
    gap: 16,
  },

  heroEyebrow: {
    color: "#A1A1AA",
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "700",
  },

  heroTitle: {
    color: COLORS.white,
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1,
  },

  heroDescription: {
    color: "#D4D4D8",
    fontSize: 15,
    lineHeight: 23,
  },

  heading: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.6,
  },

  eyebrow: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
  },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  card: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 16,
    gap: 12,
  },

  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.text,
  },

  mealImage: {
    backgroundColor: "#E8E8E8",
    height: 150,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },

  body: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.text,
  },

  muted: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.muted,
  },

  price: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.primary,
  },

  success: {
    color: COLORS.success,
    fontSize: 13,
    fontWeight: "700",
  },

  error: {
    color: COLORS.error,
    fontSize: 14,
    fontWeight: "600",
  },

  errorBox: {
    backgroundColor: "#FEF2F2",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.error,
    padding: 14,
    borderRadius: 5,
    gap: 10,
  },

  status: {
    color: COLORS.success,
    backgroundColor: "#F4F4F5",
    padding: 6,
    borderRadius: 4,
    fontSize: 12,
    fontWeight: "600",
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },

  quantityRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },

  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  button: {
    minHeight: 44,
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: "#3F3F46",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 5,
    justifyContent: "center",
    alignItems: "center",
  },

  buttonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },

  secondaryButton: {
    backgroundColor: "#F4F4F5",
    borderColor: COLORS.border,
  },

  secondaryText: {
    color: COLORS.primary,
  },

  field: {
    gap: 7,
  },

  label: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "700",
  },

  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 5,
    minHeight: 48,
    padding: 12,
    fontSize: 16,
    color: COLORS.text,
  },

  notice: {
    backgroundColor: "#F4F4F5",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
    borderRadius: 5,
    padding: 16,
    gap: 10,
  },

  metric: {
    flexGrow: 1,
    minWidth: 125,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    gap: 10,
  },

  metricValue: {
    color: COLORS.primary,
    fontSize: 28,
    fontWeight: "800",
  },
});
