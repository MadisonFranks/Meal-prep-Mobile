
-- Meal Prep Mobile App
-- Project Check-In 2: Sample Database Data
-- Consistent with Check-In 1

-- Sample Customers
INSERT INTO Customers
    (CustomerID, FirstName, LastName, Email, Phone)
VALUES
    (1, 'Emma', 'Johnson', 'emma@example.com', '316-555-0101'),
    (2, 'Olivia', 'Smith', 'olivia@example.com', '316-555-0102'),
    (3, 'Noah', 'Williams', 'noah@example.com', '316-555-0103');

-- Sample Menu Items
INSERT INTO MenuItems
    (MenuItemID, ItemName, Description, Price,
     Calories, Protein, Carbs, Fat, IsAvailable)
VALUES
    (1, 'Grilled Chicken Bowl',
     'Grilled chicken with rice and vegetables',
     12.00, 520, 42, 48, 14, TRUE),

    (2, 'Taco Bowl',
     'Seasoned beef with rice, beans, and vegetables',
     11.00, 580, 35, 55, 18, TRUE),

    (3, 'Protein Pasta',
     'High-protein pasta with chicken and tomato sauce',
     13.00, 610, 45, 62, 16, TRUE),

    (4, 'Turkey Meatballs',
     'Turkey meatballs with vegetables and rice',
     12.50, 490, 40, 44, 15, FALSE);

-- Sample Pickup Locations
-- Main Pickup Location matches the original orders
INSERT INTO PickupLocations
    (PickupLocationID, LocationName, Address, IsActive)
VALUES
    (1, 'Main Pickup Location', NULL, TRUE),
    (2, 'Secondary Pickup Location', NULL, TRUE);

-- Sample Bulk Discount Rules
-- Example rules for demonstrating database functionality
INSERT INTO BulkDiscounts
    (BulkDiscountID, DiscountName, MinimumQuantity,
     DiscountPercent, IsActive)
VALUES
    (1, '5 Meal Discount', 5, 10.00, TRUE),
    (2, '10 Meal Discount', 10, 15.00, TRUE);

-- Sample Orders
-- Orders 101, 102, and 103 preserve original totals
-- Order 104 demonstrates a bulk-order discount
INSERT INTO Orders
    (OrderID, CustomerID, OrderDate, Subtotal,
     DiscountAmount, TotalAmount, OrderStatus,
     PickupLocationID, BulkDiscountID)
VALUES
    (101, 1, '2026-10-04', 37.00,
     0.00, 37.00, 'Preparing', 1, NULL),

    (102, 2, '2026-10-04', 24.00,
     0.00, 24.00, 'Ready', 1, NULL),

    (103, 1, '2026-10-05', 26.00,
     0.00, 26.00, 'Received', 1, NULL),

    (104, 3, '2026-10-06', 60.00,
     6.00, 54.00, 'Received', 2, 1);

-- Sample Order Items
-- Original OrderItemIDs 1 through 4 remain unchanged
INSERT INTO OrderItems
    (OrderItemID, OrderID, MenuItemID,
     Quantity, PriceAtPurchase)
VALUES
    (1, 101, 1, 2, 12.00),
    (2, 101, 3, 1, 13.00),

    (3, 102, 1, 2, 12.00),

    (4, 103, 3, 2, 13.00),

    -- Order 104: 5 meals at $12 each
    (5, 104, 1, 5, 12.00);
