
-- TEST 1: Database integrity

PRAGMA integrity_check;

-- TEST 2: Foreign key integrity

PRAGMA foreign_key_check;

-- TEST 3: Inspect primary key definitions

PRAGMA table_info(Customers);
PRAGMA table_info(MenuItems);
PRAGMA table_info(Orders);
PRAGMA table_info(OrderItems);

-- TEST 4: Customer weekly menu

SELECT
    MenuItemID,
    ItemName,
    Price,
    Calories,
    Protein,
    Carbs,
    Fat
FROM MenuItems
WHERE IsAvailable = 1;

-- TEST 5: Admin menu

SELECT
    MenuItemID,
    ItemName,
    Price,
    IsAvailable
FROM MenuItems
ORDER BY MenuItemID;

-- TEST 6: Active pickup locations

SELECT *
FROM PickupLocations
WHERE IsActive = 1;

-- TEST 7: Active bulk discounts

SELECT *
FROM BulkDiscounts
WHERE IsActive = 1
ORDER BY MinimumQuantity;

-- TEST 8: Customer order history

SELECT
    o.OrderID,
    c.FirstName,
    c.LastName,
    o.OrderDate,
    o.Subtotal,
    o.DiscountAmount,
    o.TotalAmount,
    o.OrderStatus,
    p.LocationName
FROM Orders o
JOIN Customers c
    ON o.CustomerID = c.CustomerID
JOIN PickupLocations p
    ON o.PickupLocationID = p.PickupLocationID
ORDER BY o.OrderID DESC;

-- TEST 9: Order details

SELECT
    oi.OrderID,
    m.ItemName,
    oi.Quantity,
    oi.PriceAtPurchase,
    ROUND(
        oi.Quantity * oi.PriceAtPurchase,
        2
    ) AS LineTotal
FROM OrderItems oi
JOIN MenuItems m
    ON oi.MenuItemID = m.MenuItemID
ORDER BY oi.OrderID DESC;

-- TEST 10: Verify order totals

SELECT
    OrderID,
    Subtotal,
    DiscountAmount,
    TotalAmount
FROM Orders
WHERE ABS(
    TotalAmount -
    (Subtotal - DiscountAmount)
) > 0.005;

-- Expected result: zero rows.

-- TEST 11: Duplicate order items

SELECT
    OrderID,
    MenuItemID,
    COUNT(*) AS DuplicateCount
FROM OrderItems
GROUP BY OrderID, MenuItemID
HAVING COUNT(*) > 1;

-- Expected result: zero rows.

-- TEST 12: Inspect missing primary keys

SELECT *
FROM Orders
WHERE OrderID IS NULL;

SELECT *
FROM MenuItems
WHERE MenuItemID IS NULL;

-- Expected result: zero rows.

-- TEST 13: Investigate query execution

EXPLAIN QUERY PLAN
SELECT *
FROM MenuItems
WHERE IsAvailable = 1;

-- TEST 14: Most recently created order

SELECT *
FROM Orders
ORDER BY OrderID DESC
LIMIT 1;

-- TEST 15: Verify saved order items

SELECT *
FROM OrderItems
WHERE OrderID = (
    SELECT MAX(OrderID)
    FROM Orders
);
