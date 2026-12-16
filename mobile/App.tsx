
import React, { useEffect, useState } from "react";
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
};

type Location = {
  PickupLocationID: number;
  LocationName: string;
  Address: string;
  IsActive: number;
};

type Discount = {
  BulkDiscountID: number;
  DiscountName: string;
  MinimumQuantity: number;
  DiscountPercent: number;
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

async function api<T>(
  endpoint: string,
  method = "GET",
  body?: object
): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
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
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  numeric?: boolean;
  multiline?: boolean;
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
  const [page, setPage] = useState("Home");

  const [meals, setMeals] = useState<Meal[]>([]);
  const [adminMeals, setAdminMeals] = useState<Meal[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [dashboard, setDashboard] = useState<Dashboard>({
    customers: 0,
    meals: 0,
    orders: 0,
    revenue: 0,
  });

  const [cart, setCart] = useState<Record<number, number>>({});
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);

  const [customerID, setCustomerID] = useState<number | null>(null);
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

  const [discountName, setDiscountName] = useState("");
  const [minimum, setMinimum] = useState("");
  const [percent, setPercent] = useState("");

  // LOAD DATABASE RECORDS

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        menuData,
        adminMenuData,
        customerData,
        locationData,
        discountData,
        orderData,
        dashboardData,
      ] = await Promise.all([
        api<Meal[]>("/api/menu"),
        api<Meal[]>("/api/admin/menu"),
        api<Customer[]>("/api/customers"),
        api<Location[]>("/api/pickup-locations"),
        api<Discount[]>("/api/discounts"),
        api<Order[]>("/api/orders"),
        api<Dashboard>("/api/admin/dashboard"),
      ]);

      setMeals(menuData);
      setAdminMeals(adminMenuData);
      setCustomers(customerData);
      setLocations(locationData);
      setDiscounts(discountData);
      setOrders(orderData);
      setDashboard(dashboardData);

      setCustomerID(previous =>
        customerData.some(c => c.CustomerID === previous)
          ? previous
          : null
      );

      setPickupID(previous =>
        locationData.some(l => l.PickupLocationID === previous)
          ? previous
          : null
      );

      setConnected(true);
    } catch (err) {
      setConnected(false);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the database."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const navigate = (destination: string) => {
    setMessage("");
    setError("");
    setPage(destination);
  };

  const switchMode = (destination: string) => {
    setMode(destination);
    navigate(destination === "customer" ? "Home" : "Overview");
  };

  const perform = async (action: () => Promise<void>) => {
    if (busy) return;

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
      setBusy(false);
    }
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
  const total = cartCount * pricePerMeal;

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
      setError("Select a customer account.");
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
        CustomerID: customerID,
        PickupLocationID: pickupID,
        items: cartItems,
      });

      setConfirmation(result);
      setCart({});
      setPage("Confirmation");

      await loadData();
    });
  };

  // CREATE CUSTOMER

  const createCustomer = () => {
    if (!firstName.trim() || !lastName.trim()) {
      setError("First and last names are required.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }

    if (phone && !/^[0-9()+\-\s]{7,20}$/.test(phone)) {
      setError("Enter a valid phone number.");
      return;
    }

    perform(async () => {
      const result = await api<{ CustomerID: number }>(
        "/api/customers",
        "POST",
        {
          FirstName: firstName.trim(),
          LastName: lastName.trim(),
          Email: email.trim(),
          Phone: phone.trim(),
        }
      );

      await loadData();

      setCustomerID(result.CustomerID);
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      setMessage("Customer account saved to the database.");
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

  // CREATE BULK DISCOUNT

  const createDiscount = () => {
    if (!discountName.trim()) {
      setError("Discount name is required.");
      return;
    }

    if (
      !Number.isInteger(Number(minimum)) ||
      Number(minimum) < 1
    ) {
      setError("Minimum quantity must be a positive integer.");
      return;
    }

    if (
      !percent.trim() ||
      !Number.isFinite(Number(percent)) ||
      Number(percent) <= 0 ||
      Number(percent) > 100
    ) {
      setError("Discount must be between 0 and 100 percent.");
      return;
    }

    perform(async () => {
      await api("/api/discounts", "POST", {
        DiscountName: discountName.trim(),
        MinimumQuantity: Number(minimum),
        DiscountPercent: Number(percent),
      });

      setDiscountName("");
      setMinimum("");
      setPercent("");

      await loadData();
      setMessage("Bulk discount saved.");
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
        {meal.Calories} CAL Â· {meal.Protein}G PROTEIN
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
              const meal = adminMeals.find(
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
                      title="âˆ’"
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

            <Text style={styles.label}>Select Customer</Text>

            {customers.map(customer => (
              <Button
                key={customer.CustomerID}
                title={`${customer.FirstName} ${customer.LastName}`}
                secondary={customerID !== customer.CustomerID}
                onPress={() => setCustomerID(customer.CustomerID)}
              />
            ))}

            <Button
              title="Create Customer Account"
              secondary
              onPress={() => navigate("Account")}
            />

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
              disabled={busy || !connected || cartCount < 3}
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
                  Select a customer account first.
                </Text>

                <Button
                  title="Select Account"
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
        return (
          <>
            <Text style={styles.heading}>My Account</Text>

            <Text style={styles.muted}>
              Select an existing demo customer or create a new record.
            </Text>

            {customers.map(customer => (
              <View key={customer.CustomerID} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {customer.FirstName} {customer.LastName}
                </Text>

                <Text style={styles.muted}>
                  {customer.Email}
                </Text>

                <Button
                  title={
                    customerID === customer.CustomerID
                      ? "Selected"
                      : "Use This Account"
                  }
                  secondary={customerID !== customer.CustomerID}
                  onPress={() => setCustomerID(customer.CustomerID)}
                />
              </View>
            ))}

            <Text style={styles.heading}>Create Account</Text>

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
              label="Email"
              value={email}
              onChangeText={setEmail}
            />

            <Field
              label="Phone"
              value={phone}
              onChangeText={setPhone}
            />

            <Button
              title="Create Account"
              disabled={busy || !connected}
              onPress={createCustomer}
            />

            {!!cartCount && (
              <Button
                title="Return to Checkout"
                secondary
                onPress={() => navigate("Checkout")}
              />
            )}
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
            <Button
              title="Customer"
              secondary={mode === "customer"}
              onPress={() => switchMode("customer")}
            />

            <Button
              title="Admin"
              secondary={mode === "admin"}
              onPress={() => switchMode("admin")}
            />
          </View>
        </View>

        <View style={styles.connectionBar}>
          <Text
            style={connected ? styles.success : styles.muted}
          >
            {loading
              ? "Connecting..."
              : connected
                ? "â— Database Connected"
                : "â— Database Disconnected"}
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
