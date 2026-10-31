
-- Meal Prep Mobile App Database
-- Project Check-In 2: Normalization and Architectural Evolution
-- Expanded Database Schema

-- Customers table
-- Stores customer account and contact information
CREATE TABLE Customers (
    CustomerID INT PRIMARY KEY,
    FirstName VARCHAR(50) NOT NULL,
    LastName VARCHAR(50) NOT NULL,
    Email VARCHAR(100) UNIQUE NOT NULL,
    Phone VARCHAR(20)
);

-- MenuItems table
-- Stores meals, nutrition information, and availability
CREATE TABLE MenuItems (
    MenuItemID INT PRIMARY KEY,
    ItemName VARCHAR(100) NOT NULL,
    Description VARCHAR(255),
    Price DECIMAL(6,2) NOT NULL CHECK (Price >= 0),
    Calories INT CHECK (Calories >= 0),
    Protein INT CHECK (Protein >= 0),
    Carbs INT CHECK (Carbs >= 0),
    Fat INT CHECK (Fat >= 0),
    IsAvailable BOOLEAN NOT NULL
);

-- PickupLocations table
-- Stores available pickup locations
CREATE TABLE PickupLocations (
    PickupLocationID INT PRIMARY KEY,
    LocationName VARCHAR(100) NOT NULL,
    Address VARCHAR(255),
    IsActive BOOLEAN NOT NULL
);

-- BulkDiscounts table
-- Stores quantity-based discount rules
CREATE TABLE BulkDiscounts (
    BulkDiscountID INT PRIMARY KEY,
    DiscountName VARCHAR(100) NOT NULL,
    MinimumQuantity INT NOT NULL
        CHECK (MinimumQuantity > 0),
    DiscountPercent DECIMAL(5,2) NOT NULL
        CHECK (DiscountPercent >= 0
               AND DiscountPercent <= 100),
    IsActive BOOLEAN NOT NULL
);

-- Orders table
-- Stores customer orders, pickup selections,
-- and applied bulk discounts
CREATE TABLE Orders (
    OrderID INT PRIMARY KEY,
    CustomerID INT NOT NULL,
    OrderDate DATE NOT NULL,
    Subtotal DECIMAL(8,2) NOT NULL
        CHECK (Subtotal >= 0),
    DiscountAmount DECIMAL(8,2) NOT NULL DEFAULT 0
        CHECK (DiscountAmount >= 0),
    TotalAmount DECIMAL(8,2) NOT NULL
        CHECK (TotalAmount >= 0),
    OrderStatus VARCHAR(30) NOT NULL,
    PickupLocationID INT NOT NULL,
    BulkDiscountID INT,

    FOREIGN KEY (CustomerID)
        REFERENCES Customers(CustomerID),

    FOREIGN KEY (PickupLocationID)
        REFERENCES PickupLocations(PickupLocationID),

    FOREIGN KEY (BulkDiscountID)
        REFERENCES BulkDiscounts(BulkDiscountID),

    CHECK (DiscountAmount <= Subtotal),
    CHECK (TotalAmount = Subtotal - DiscountAmount)
);

-- OrderItems table
-- Connects individual meals to customer orders
CREATE TABLE OrderItems (
    OrderItemID INT PRIMARY KEY,
    OrderID INT NOT NULL,
    MenuItemID INT NOT NULL,
    Quantity INT NOT NULL CHECK (Quantity > 0),
    PriceAtPurchase DECIMAL(6,2) NOT NULL
        CHECK (PriceAtPurchase >= 0),

    FOREIGN KEY (OrderID)
        REFERENCES Orders(OrderID),

    FOREIGN KEY (MenuItemID)
        REFERENCES MenuItems(MenuItemID),

    UNIQUE (OrderID, MenuItemID)
);
