
-- Meal Prep Mobile App
-- Project Check-In 2: Database Queries
-- Expanded Six-Table Database

-- Query 1: Show all currently available meals
SELECT *
FROM MenuItems
WHERE IsAvailable = TRUE;


-- Query 2: Show meal names, prices, and nutrition
SELECT
    ItemName,
    Price,
    Calories,
    Protein,
    Carbs,
    Fat
FROM MenuItems;


-- Query 3: Show all orders for a specific customer
-- Customer 1 = Emma Johnson
SELECT *
FROM Orders
WHERE CustomerID = 1;


-- Query 4: Show orders with customer information
SELECT
    Customers.FirstName,
    Customers.LastName,
    Orders.OrderID,
    Orders.OrderDate,
    Orders.TotalAmount,
    Orders.OrderStatus
FROM Customers
JOIN Orders
    ON Customers.CustomerID = Orders.CustomerID;


-- Query 5: Show meals contained in Order 101
SELECT
    MenuItems.ItemName,
    OrderItems.Quantity,
    OrderItems.PriceAtPurchase,
    OrderItems.Quantity * OrderItems.PriceAtPurchase
        AS LineTotal
FROM OrderItems
JOIN MenuItems
    ON OrderItems.MenuItemID = MenuItems.MenuItemID
WHERE OrderItems.OrderID = 101;


-- Query 6: Show orders with pickup location information
SELECT
    Orders.OrderID,
    Customers.FirstName,
    Customers.LastName,
    PickupLocations.LocationName,
    Orders.OrderStatus
FROM Orders
JOIN Customers
    ON Orders.CustomerID = Customers.CustomerID
JOIN PickupLocations
    ON Orders.PickupLocationID =
       PickupLocations.PickupLocationID;


-- Query 7: Show orders with bulk discounts
SELECT
    Orders.OrderID,
    Customers.FirstName,
    Customers.LastName,
    BulkDiscounts.DiscountName,
    BulkDiscounts.DiscountPercent,
    Orders.Subtotal,
    Orders.DiscountAmount,
    Orders.TotalAmount
FROM Orders
JOIN Customers
    ON Orders.CustomerID = Customers.CustomerID
JOIN BulkDiscounts
    ON Orders.BulkDiscountID =
       BulkDiscounts.BulkDiscountID;


-- Query 8: Verify order totals from order items
SELECT
    Orders.OrderID,
    SUM(
        OrderItems.Quantity *
        OrderItems.PriceAtPurchase
    ) AS CalculatedSubtotal,
    Orders.Subtotal AS StoredSubtotal,
    Orders.DiscountAmount,
    Orders.TotalAmount AS StoredTotal,
    SUM(
        OrderItems.Quantity *
        OrderItems.PriceAtPurchase
    ) - Orders.DiscountAmount
        AS CalculatedTotal
FROM Orders
JOIN OrderItems
    ON Orders.OrderID = OrderItems.OrderID
GROUP BY
    Orders.OrderID,
    Orders.Subtotal,
    Orders.DiscountAmount,
    Orders.TotalAmount;
