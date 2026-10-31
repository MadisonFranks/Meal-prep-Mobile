# Meal-prep-Mobile
Meal-prep application for Database course project


## Project Check-In 2: Database Evolution

The Meal Prep Mobile application uses a relational SQLite database to support customer accounts, meal ordering, weekly menu management, pickup locations, and bulk-order discounts.

### Database Structure

The database contains six tables:

1. Customers - Stores customer information.
2. MenuItems - Stores meals, prices, nutrition, and availability.
3. Orders - Stores customer orders and totals.
4. OrderItems - Stores individual meals in each order.
5. PickupLocations - Stores available pickup locations.
6. BulkDiscounts - Stores quantity-based discount rules.

### Database Improvements

Check-In 2 expands the original four-table design by adding:

- Separate pickup location management.
- Bulk-order discount rules.
- Subtotal and discount tracking.
- Additional primary key, foreign key, UNIQUE, and CHECK constraints.

The database is designed to reduce redundant information and support normalization through Third Normal Form (3NF).

### Database Files

- `database/schema.sql` - Creates the database tables.
- `database/sample-data.sql` - Inserts sample records.
- `database/queries.sql` - Contains eight example SQL queries.

### Running the Database

From the project directory:

```text
sqlite3 mealprep.db
```

Within SQLite:

```text
PRAGMA foreign_keys = ON;
.read database/schema.sql
.read database/sample-data.sql
.read database/queries.sql
```

The schema and sample-data scripts should be run on a new, empty database.

### Sample Data

The database includes three customers, four menu items, two pickup locations, two bulk-discount rules, and four example orders.

Orders 101-103 preserve the original Check-In 1 transactions. Order 104 demonstrates a five-meal purchase with an illustrative 10% bulk discount.

### Future Development

The database will eventually support a cross-platform mobile application. Future features may include payment processing, promotional codes, push notifications, and pickup reminders.
