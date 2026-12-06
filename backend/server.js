
const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json({ limit: "100kb" }));

const db = new Database(
  path.join(__dirname, "..", "mealprep.db"),
  { fileMustExist: true }
);

db.pragma("foreign_keys = ON");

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

// API STATUS

app.get("/", (req, res) => {
  res.json({
    message: "Meal Prep Mobile API is running!",
    database: "Connected"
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
  `).get(req.params.id);

  if (!meal) fail("Meal not found.", 404);

  res.json(meal);
}));

app.post("/api/menu", route((req, res) => {
  const {
    ItemName,
    Description = "",
    Price,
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

  if (
    Price === "" ||
    Price == null ||
    !Number.isFinite(Number(Price)) ||
    Number(Price) <= 0
  ) {
    fail("Enter a valid meal price.");
  }

  const nutrition = [Calories, Protein, Carbs, Fat];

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
      round(Number(Price)),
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

app.patch("/api/menu/:id/availability", route((req, res) => {
  const { IsAvailable } = req.body;

  if (![0, 1, true, false].includes(IsAvailable)) {
    fail("Invalid availability.");
  }

  const result = db.prepare(`
    UPDATE MenuItems
    SET IsAvailable = ?
    WHERE MenuItemID = ?
  `).run(IsAvailable ? 1 : 0, req.params.id);

  if (!result.changes) fail("Meal not found.", 404);

  res.json({ message: "Availability updated." });
}));

// CUSTOMERS

app.get("/api/customers", route((req, res) => {
  res.json(db.prepare(`
    SELECT CustomerID, FirstName, LastName,
           Email, Phone
    FROM Customers
    ORDER BY CustomerID
  `).all());
}));

app.post("/api/customers", route((req, res) => {
  const {
    FirstName,
    LastName,
    Email,
    Phone = ""
  } = req.body;

  if (
    typeof FirstName !== "string" ||
    typeof LastName !== "string" ||
    !FirstName.trim() ||
    !LastName.trim()
  ) {
    fail("First and last names are required.");
  }

  if (
    typeof Email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Email.trim())
  ) {
    fail("Enter a valid email address.");
  }

  const email = Email.trim().toLowerCase();

  const id = db.transaction(() => {
    const existing = db.prepare(`
      SELECT CustomerID FROM Customers
      WHERE LOWER(Email) = ?
    `).get(email);

    if (existing) {
      fail("Email already exists.", 409);
    }

    const id = nextId("Customers", "CustomerID");

    db.prepare(`
      INSERT INTO Customers (
        CustomerID, FirstName,
        LastName, Email, Phone
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      id,
      FirstName.trim(),
      LastName.trim(),
      email,
      String(Phone)
    );

    return id;
  }).immediate();

  res.status(201).json({
    message: "Customer created.",
    CustomerID: id
  });
}));

// PICKUP LOCATIONS

app.get("/api/pickup-locations", route((req, res) => {
  res.json(db.prepare(`
    SELECT * FROM PickupLocations
    WHERE IsActive = 1
  `).all());
}));

app.post("/api/pickup-locations", route((req, res) => {
  const { LocationName, Address = "" } = req.body;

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

// BULK DISCOUNTS

app.get("/api/discounts", route((req, res) => {
  res.json(db.prepare(`
    SELECT * FROM BulkDiscounts
    WHERE IsActive = 1
    ORDER BY MinimumQuantity
  `).all());
}));

app.post("/api/discounts", route((req, res) => {
  const {
    DiscountName,
    MinimumQuantity,
    DiscountPercent
  } = req.body;

  if (
    typeof DiscountName !== "string" ||
    !DiscountName.trim() ||
    !Number.isInteger(Number(MinimumQuantity)) ||
    Number(MinimumQuantity) <= 0 ||
    DiscountPercent == null ||
    DiscountPercent === "" ||
    !Number.isFinite(Number(DiscountPercent)) ||
    Number(DiscountPercent) < 0 ||
    Number(DiscountPercent) > 100
  ) {
    fail("Invalid discount rule.");
  }

  const id = db.transaction(() => {
    const id = nextId(
      "BulkDiscounts",
      "BulkDiscountID"
    );

    db.prepare(`
      INSERT INTO BulkDiscounts (
        BulkDiscountID,
        DiscountName,
        MinimumQuantity,
        DiscountPercent,
        IsActive
      )
      VALUES (?, ?, ?, ?, 1)
    `).run(
      id,
      DiscountName.trim(),
      Number(MinimumQuantity),
      Number(DiscountPercent)
    );

    return id;
  }).immediate();

  res.status(201).json({
    message: "Discount saved.",
    BulkDiscountID: id
  });
}));

// ORDER CREATION

const createOrder = db.transaction(body => {
  const {
    CustomerID,
    PickupLocationID,
    items
  } = body;

  const customer = db.prepare(`
    SELECT CustomerID FROM Customers
    WHERE CustomerID = ?
  `).get(CustomerID ?? null);

  if (!customer) fail("Invalid customer.");

  const location = db.prepare(`
    SELECT * FROM PickupLocations
    WHERE PickupLocationID = ?
    AND IsActive = 1
  `).get(PickupLocationID ?? null);

  if (!location) fail("Invalid pickup location.");

  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 100
  ) {
    fail("Your cart is empty or invalid.");
  }

  let subtotalCents = 0;
  let totalQuantity = 0;

  const quantities = new Map();

  for (const item of items) {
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

    subtotalCents +=
      Math.round(meal.Price * 100) * quantity;

    totalQuantity += quantity;

    orderItems.push({
      MenuItemID: id,
      Quantity: quantity,
      PriceAtPurchase: meal.Price
    });
  }

  const discount = db.prepare(`
    SELECT * FROM BulkDiscounts
    WHERE IsActive = 1
    AND MinimumQuantity <= ?
    ORDER BY MinimumQuantity DESC,
             DiscountPercent DESC,
             BulkDiscountID DESC
    LIMIT 1
  `).get(totalQuantity);

  const discountCents = Math.round(
    subtotalCents *
    ((discount?.DiscountPercent || 0) / 100)
  );

  const subtotal = subtotalCents / 100;
  const discountAmount = discountCents / 100;

  const orderID = nextId("Orders", "OrderID");

  // Calculate TotalAmount inside SQL to match
  // the existing database CHECK constraint.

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
      ?, ?, DATE('now'),
      ?, ?, ? - ?,
      'Received', ?, ?
    )
  `).run(
    orderID,
    CustomerID,
    subtotal,
    discountAmount,
    subtotal,
    discountAmount,
    PickupLocationID,
    discount?.BulkDiscountID ?? null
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
    TotalAmount: (subtotalCents - discountCents) / 100,
    OrderStatus: "Received",
    Quantity: totalQuantity
  };
});

app.post("/api/orders", route((req, res) => {
  const order = createOrder.immediate(req.body);

  res.status(201).json({
    message: "Order saved successfully.",
    ...order
  });
}));

// ORDER HISTORY

app.get("/api/orders", route((req, res) => {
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
    ORDER BY o.OrderID DESC
  `).all();

  res.json(orders);
}));

app.get("/api/orders/:id/items", route((req, res) => {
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

app.patch("/api/orders/:id/status", route((req, res) => {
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

  if (!result.changes) fail("Order not found.", 404);

  res.json({ message: "Order status updated." });
}));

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

  res.json({
    customers,
    meals,
    orders,
    revenue: round(revenue)
  });
}));

// DATABASE INTEGRITY TESTING

app.get("/api/health", route((req, res) => {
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

app.listen(PORT, "0.0.0.0", () => {
  console.log("==============================");
  console.log("MEAL PREP MOBILE API");
  console.log("Database connected successfully");
  console.log(`http://localhost:${PORT}`);
  console.log("==============================");
});
