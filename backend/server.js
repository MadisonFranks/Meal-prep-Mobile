
const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");
const createAuthRouter = require("./auth-routes");
const {
  requireAuth,
  removeExpiredSessions
} = require("./auth");

const app = express();
const PORT = 3000;

const MINIMUM_MEALS = 3;
const BULK_THRESHOLD = 10;
const STANDARD_PRICE = 12;
const BULK_PRICE = 11;
const WORKOUT_DISCOUNT_PERCENT = 10;

app.use(cors());
app.use(express.json({ limit: "100kb" }));

const db = new Database(
  path.join(__dirname, "..", "mealprep.db"),
  { fileMustExist: true }
);

db.pragma("foreign_keys = ON");

removeExpiredSessions(db);

const customerOnly = requireAuth(db, "customer");
const adminOnly = requireAuth(db, "admin");
const authenticated = requireAuth(db);

app.use("/api/auth", createAuthRouter(db));
app.use("/api/admin", adminOnly);

// HELPER FUNCTIONS

function nextId(table, column) {
  return db.prepare(`
    SELECT COALESCE(MAX(${column}), 0) + 1 AS id
    FROM ${table}
  `).get().id;
}

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function route(handler) {
  return (req, res, next) => {
    try {
      handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

const round = value =>
  Math.round(value * 100) / 100;

function getMealPrice(quantity) {
  return quantity >= BULK_THRESHOLD
    ? BULK_PRICE
    : STANDARD_PRICE;
}

function getCentralDate() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function getWeekRange() {
  const date = new Date(
    `${getCentralDate()}T00:00:00Z`
  );

  const day = date.getUTCDay();
  const offset = day === 0 ? 6 : day - 1;

  date.setUTCDate(date.getUTCDate() - offset);

  const start = date.toISOString().slice(0, 10);

  date.setUTCDate(date.getUTCDate() + 6);

  const end = date.toISOString().slice(0, 10);

  return { start, end };
}

// API STATUS

app.get("/", (req, res) => {
  res.json({
    message: "MACRO Academy API is running!",
    database: "Connected"
  });
});

// PRICING

app.get("/api/pricing", (req, res) => {
  res.json({
    minimumMeals: MINIMUM_MEALS,
    bulkThreshold: BULK_THRESHOLD,
    standardPrice: STANDARD_PRICE,
    bulkPrice: BULK_PRICE,
    workoutDiscountPercent: WORKOUT_DISCOUNT_PERCENT
  });
});

// MENU ITEMS

app.get("/api/menu", route((req, res) => {
  res.json(db.prepare(`
    SELECT * FROM MenuItems
    WHERE IsAvailable = 1
    ORDER BY MenuItemID
  `).all());
}));

app.get("/api/admin/menu", route((req, res) => {
  res.json(db.prepare(`
    SELECT * FROM MenuItems
    ORDER BY MenuItemID
  `).all());
}));

app.get("/api/menu/:id", route((req, res) => {
  const meal = db.prepare(`
    SELECT * FROM MenuItems
    WHERE MenuItemID = ?
      AND IsAvailable = 1
  `).get(req.params.id);

  if (!meal) fail("Meal not found.", 404);

  res.json(meal);
}));

app.post("/api/menu", adminOnly, route((req, res) => {
  const {
    ItemName,
    Description = "",
    Calories = 0,
    Protein = 0,
    Carbs = 0,
    Fat = 0
  } = req.body;

  if (
    typeof ItemName !== "string" ||
    !ItemName.trim() ||
    ItemName.trim().length > 100
  ) {
    fail("Enter a valid meal name.");
  }

  const nutrition = [
    Calories, Protein, Carbs, Fat
  ];

  if (nutrition.some(value =>
    !Number.isInteger(Number(value)) ||
    Number(value) < 0
  )) {
    fail("Nutrition values must be nonnegative integers.");
  }

  const id = db.transaction(() => {
    const id = nextId("MenuItems", "MenuItemID");

    db.prepare(`
      INSERT INTO MenuItems (
        MenuItemID, ItemName, Description,
        Price, Calories, Protein, Carbs,
        Fat, IsAvailable
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      id,
      ItemName.trim(),
      String(Description),
      STANDARD_PRICE,
      Number(Calories),
      Number(Protein),
      Number(Carbs),
      Number(Fat)
    );

    return id;
  }).immediate();

  res.status(201).json({
    message: "Meal saved.",
    MenuItemID: id
  });
}));

app.patch("/api/menu/:id/availability", adminOnly, route((req, res) => {
  const { IsAvailable } = req.body;

  if (![0, 1, true, false].includes(IsAvailable)) {
    fail("Invalid availability.");
  }

  const result = db.prepare(`
    UPDATE MenuItems
    SET IsAvailable = ?
    WHERE MenuItemID = ?
  `).run(IsAvailable ? 1 : 0, req.params.id);

  if (!result.changes) {
    fail("Meal not found.", 404);
  }

  res.json({
    message: "Availability updated."
  });
}));

// CUSTOMERS

app.get("/api/customers", adminOnly, route((req, res) => {
  res.json(db.prepare(`
    SELECT CustomerID, FirstName, LastName,
           Email, Phone, IsWorkoutClient
    FROM Customers
    ORDER BY CustomerID
  `).all());
}));

// ADMIN WORKOUT CLIENT MANAGEMENT

app.patch(
  "/api/admin/customers/:id/workout-client",
  route((req, res) => {
    const customerID = Number(req.params.id);

    if (
      !Number.isSafeInteger(customerID) ||
      customerID <= 0
    ) {
      fail("Invalid customer ID.");
    }

    const { IsWorkoutClient } = req.body || {};

    if (typeof IsWorkoutClient !== "boolean") {
      fail("Workout client status must be true or false.");
    }

    const updateCustomer = db.transaction(() => {
      const result = db.prepare(`
        UPDATE Customers
        SET IsWorkoutClient = ?
        WHERE CustomerID = ?
      `).run(
        IsWorkoutClient ? 1 : 0,
        customerID
      );

      if (!result.changes) {
        fail("Customer not found.", 404);
      }

      return db.prepare(`
        SELECT
          CustomerID,
          FirstName,
          LastName,
          Email,
          Phone,
          IsWorkoutClient
        FROM Customers
        WHERE CustomerID = ?
      `).get(customerID);
    });

    const customer = updateCustomer.immediate();

    res.json({
      message: IsWorkoutClient
        ? "Workout client discount enabled."
        : "Workout client discount disabled.",
      customer: {
        ...customer,
        IsWorkoutClient:
          customer.IsWorkoutClient === 1
      }
    });
  })
);


app.post("/api/customers", (req, res) => {
  res.status(410).json({
    error: "Please register using /api/auth/register."
  });
});

// Authentication is required for customer orders.
// PICKUP LOCATIONS

app.get("/api/pickup-locations", route((req, res) => {
  res.json(db.prepare(`
    SELECT * FROM PickupLocations
    WHERE IsActive = 1
  `).all());
}));

app.post("/api/pickup-locations", adminOnly, route((req, res) => {
  const {
    LocationName,
    Address = ""
  } = req.body;

  if (
    typeof LocationName !== "string" ||
    !LocationName.trim()
  ) {
    fail("Location name is required.");
  }

  const id = db.transaction(() => {
    const id = nextId(
      "PickupLocations",
      "PickupLocationID"
    );

    db.prepare(`
      INSERT INTO PickupLocations (
        PickupLocationID,
        LocationName,
        Address,
        IsActive
      )
      VALUES (?, ?, ?, 1)
    `).run(
      id,
      LocationName.trim(),
      String(Address)
    );

    return id;
  }).immediate();

  res.status(201).json({
    message: "Location saved.",
    PickupLocationID: id
  });
}));

// LEGACY BULK DISCOUNTS
// Historical records remain in the database.
// New orders use fixed quantity-based pricing.

app.get("/api/discounts", (req, res) => {
  res.json([]);
});

app.post("/api/discounts", adminOnly, (req, res) => {
  res.status(400).json({
    error: "Pricing is now based on fixed meal quantities."
  });
});

// ORDER CREATION

const createOrder = db.transaction(body => {
  const {
    CustomerID,
    PickupLocationID,
    items
  } = body;

  const customer = db.prepare(`
    SELECT CustomerID, IsWorkoutClient
    FROM Customers
    WHERE CustomerID = ?
  `).get(CustomerID ?? null);

  if (!customer) {
    fail("Invalid customer.");
  }

  const location = db.prepare(`
    SELECT * FROM PickupLocations
    WHERE PickupLocationID = ?
    AND IsActive = 1
  `).get(PickupLocationID ?? null);

  if (!location) {
    fail("Invalid pickup location.");
  }

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 100
  ) {
    fail("Your cart is empty or invalid.");
  }

  const quantities = new Map();

  for (const item of items) {
    if (!item || typeof item !== "object") {
      fail("Invalid meal.");
    }

    const id = Number(item.MenuItemID);
    const quantity = Number(item.Quantity);

    if (
      !Number.isInteger(id) ||
      id <= 0 ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > 100
    ) {
      fail("Invalid meal or quantity.");
    }

    const combined =
      (quantities.get(id) || 0) + quantity;

    if (combined > 100) {
      fail("Maximum quantity is 100 per meal.");
    }

    quantities.set(id, combined);
  }

  const totalQuantity = Array.from(
    quantities.values()
  ).reduce((sum, quantity) => sum + quantity, 0);

  if (totalQuantity < MINIMUM_MEALS) {
    fail("A minimum of 3 meals is required.");
  }

  const unitPrice = getMealPrice(totalQuantity);
  const subtotalCents =
    totalQuantity * unitPrice * 100;

  const orderItems = [];

  for (const [id, quantity] of quantities) {
    const meal = db.prepare(`
      SELECT * FROM MenuItems
      WHERE MenuItemID = ?
      AND IsAvailable = 1
    `).get(id);

    if (!meal) {
      fail("A selected meal is unavailable.");
    }

    orderItems.push({
      MenuItemID: id,
      Quantity: quantity,
      PriceAtPurchase: unitPrice
    });
  }

  const workoutDiscountApplied =
    customer.IsWorkoutClient === 1;

  const discountCents = workoutDiscountApplied
    ? Math.round(
        subtotalCents * WORKOUT_DISCOUNT_PERCENT / 100
      )
    : 0;

  const totalCents =
    subtotalCents - discountCents;

  const subtotal = subtotalCents / 100;
  const discountAmount = discountCents / 100;
  const totalAmount = totalCents / 100;

  const orderID = nextId("Orders", "OrderID");

  db.prepare(`
    INSERT INTO Orders (
      OrderID,
      CustomerID,
      OrderDate,
      Subtotal,
      DiscountAmount,
      TotalAmount,
      OrderStatus,
      PickupLocationID,
      BulkDiscountID
    )
    VALUES (
      ?, ?, ?,
      ?, ?, ? - ?,
      'Received', ?, NULL
    )
  `).run(
    orderID,
    CustomerID,
    getCentralDate(),
    subtotal,
    discountAmount,
    subtotal,
    discountAmount,
    PickupLocationID
  );

  const insertItem = db.prepare(`
    INSERT INTO OrderItems (
      OrderItemID,
      OrderID,
      MenuItemID,
      Quantity,
      PriceAtPurchase
    )
    VALUES (?, ?, ?, ?, ?)
  `);

  let itemID = nextId(
    "OrderItems",
    "OrderItemID"
  );

  for (const item of orderItems) {
    insertItem.run(
      itemID++,
      orderID,
      item.MenuItemID,
      item.Quantity,
      item.PriceAtPurchase
    );
  }

  return {
    OrderID: orderID,
    Subtotal: subtotal,
    DiscountAmount: discountAmount,
    TotalAmount: totalAmount,
    OrderStatus: "Received",
    Quantity: totalQuantity,
    PricePerMeal: unitPrice,
    BulkPricingApplied:
      totalQuantity >= BULK_THRESHOLD,
    WorkoutDiscountApplied:
      workoutDiscountApplied,
    WorkoutDiscountPercent:
      workoutDiscountApplied
        ? WORKOUT_DISCOUNT_PERCENT
        : 0
  };
});

app.post("/api/orders", customerOnly, route((req, res) => {
  const order = createOrder.immediate({
    PickupLocationID: req.body.PickupLocationID,
    items: req.body.items,
    CustomerID: req.account.CustomerID
  });

  res.status(201).json({
    message: "Order saved successfully.",
    ...order
  });
}));

// ORDER HISTORY

app.get("/api/orders", authenticated, route((req, res) => {
  const orders = db.prepare(`
    SELECT
      o.*,
      c.FirstName,
      c.LastName,
      p.LocationName,
      (
        SELECT COALESCE(SUM(oi.Quantity), 0)
        FROM OrderItems oi
        WHERE oi.OrderID = o.OrderID
      ) AS Quantity
    FROM Orders o
    JOIN Customers c
      ON o.CustomerID = c.CustomerID
    JOIN PickupLocations p
      ON o.PickupLocationID = p.PickupLocationID
    WHERE (? = 1 OR o.CustomerID = ?)
    ORDER BY o.OrderID DESC
  `).all(
    req.account.role === "admin" ? 1 : 0,
    req.account.CustomerID ?? null
  );

  res.json(orders);
}));

app.get("/api/orders/:id/items", authenticated, route((req, res) => {

  const order = db.prepare(`
    SELECT CustomerID
    FROM Orders
    WHERE OrderID = ?
  `).get(req.params.id);

  if (
    !order ||
    (
      req.account.role !== "admin" &&
      order.CustomerID !== req.account.CustomerID
    )
  ) {
    fail("Order not found.", 404);
  }
  res.json(db.prepare(`
    SELECT
      oi.*,
      m.ItemName
    FROM OrderItems oi
    JOIN MenuItems m
      ON oi.MenuItemID = m.MenuItemID
    WHERE oi.OrderID = ?
  `).all(req.params.id));
}));

app.patch("/api/orders/:id/status", adminOnly, route((req, res) => {
  const { OrderStatus } = req.body;

  const validStatuses = [
    "Received",
    "Preparing",
    "Ready",
    "Completed",
    "Cancelled"
  ];

  if (!validStatuses.includes(OrderStatus)) {
    fail("Invalid order status.");
  }

  const result = db.prepare(`
    UPDATE Orders
    SET OrderStatus = ?
    WHERE OrderID = ?
  `).run(OrderStatus, req.params.id);

  if (!result.changes) {
    fail("Order not found.", 404);
  }

  res.json({
    message: "Order status updated."
  });
}));

// WEEKLY MEAL TALLIES

function getWeeklyTallies() {
  const { start, end } = getWeekRange();

  const mealTallies = db.prepare(`
    SELECT
      m.MenuItemID,
      m.ItemName,
      COALESCE(SUM(oi.Quantity), 0) AS Quantity
    FROM OrderItems oi
    JOIN Orders o
      ON oi.OrderID = o.OrderID
    JOIN MenuItems m
      ON oi.MenuItemID = m.MenuItemID
    WHERE DATE(o.OrderDate) BETWEEN ? AND ?
      AND o.OrderStatus != 'Cancelled'
    GROUP BY m.MenuItemID, m.ItemName
    ORDER BY Quantity DESC, m.ItemName ASC
  `).all(start, end);

  const totalMeals = mealTallies.reduce(
    (sum, meal) => sum + meal.Quantity,
    0
  );

  const totalOrders = db.prepare(`
    SELECT COUNT(*) AS total
    FROM Orders
    WHERE DATE(OrderDate) BETWEEN ? AND ?
      AND OrderStatus != 'Cancelled'
  `).get(start, end).total;

  return {
    weekStart: start,
    weekEnd: end,
    totalMeals,
    totalOrders,
    mealTallies
  };
}

app.get(
  "/api/admin/weekly-tallies",
  route((req, res) => {
    res.json(getWeeklyTallies());
  })
);

// ADMIN DASHBOARD

app.get("/api/admin/dashboard", route((req, res) => {
  const customers = db.prepare(`
    SELECT COUNT(*) AS total FROM Customers
  `).get().total;

  const meals = db.prepare(`
    SELECT COUNT(*) AS total FROM MenuItems
  `).get().total;

  const orders = db.prepare(`
    SELECT COUNT(*) AS total FROM Orders
  `).get().total;

  const revenue = db.prepare(`
    SELECT COALESCE(SUM(TotalAmount), 0) AS total
    FROM Orders
    WHERE OrderStatus != 'Cancelled'
  `).get().total;

  const weekly = getWeeklyTallies();

  res.json({
    customers,
    meals,
    orders,
    revenue: round(revenue),
    weeklyTotalMeals: weekly.totalMeals,
    weeklyTotalOrders: weekly.totalOrders,
    weekStart: weekly.weekStart,
    weekEnd: weekly.weekEnd,
    mealTallies: weekly.mealTallies
  });
}));

// DATABASE INTEGRITY TESTING

app.get("/api/health", adminOnly, route((req, res) => {
  res.json({
    integrity: db.pragma("integrity_check"),
    foreignKeys: db.pragma("foreign_key_check")
  });
}));

// ERROR HANDLING

app.use((req, res) => {
  res.status(404).json({
    error: "Endpoint not found."
  });
});

app.use((error, req, res, next) => {
  console.error(error);

  res.status(error.status || 500).json({
    error: error.status
      ? error.message
      : "Database operation failed."
  });
});

// START SERVER

app.listen(PORT, "127.0.0.1", () => {
  console.log("==============================");
  console.log("MACRO ACADEMY API");
  console.log("Database connected successfully");
  console.log("Minimum order: 3 meals");
  console.log("3-9 meals: $12 each");
  console.log("10+ meals: $11 each");
  console.log("Workout clients: Additional 10% off");
  console.log(`http://localhost:${PORT}`);
  console.log("==============================");
});
