# Schema.php - Database Schema Discovery Tool

## Overview

The `schema.php` file is a utility script that connects to your MySQL/MariaDB database and retrieves comprehensive metadata about all tables, their columns, indexes, and relationships.

## Location

`/api/schema.php`

## Features

- **Complete Table Discovery**: Retrieves all tables in the database
- **Column Information**: Detailed column metadata including:
  - Column name and type
  - Nullable status
  - Primary/Unique/Composite keys
  - Default values
  - Extra attributes (AUTO_INCREMENT, etc.)
  - Comments
  - Collation
- **Index Information**: Lists all indexes and their constituent columns
- **Foreign Key Constraints**: Identifies relationships between tables
- **Row Counts**: Shows the number of records in each table
- **JSON Output**: Returns structured JSON for easy parsing

## Usage

### Access via HTTP

```bash
GET /api/schema.php
```

### Response Format

```json
{
  "database": "academixy_local",
  "server": "localhost",
  "timestamp": "2026-01-22 21:13:26",
  "tables": [
    {
      "name": "users",
      "rows": 45,
      "columns_count": 12,
      "columns": [
        {
          "name": "id",
          "type": "int(11)",
          "nullable": false,
          "key": "PRI",
          "default": null,
          "extra": "auto_increment",
          "collation": null,
          "comment": "Primary ID"
        },
        ...
      ],
      "indexes": [
        {
          "name": "PRIMARY",
          "columns": ["id"],
          "unique": true
        },
        ...
      ],
      "foreign_keys": [
        {
          "name": "fk_users_schools",
          "column": "school_id",
          "references_table": "schools",
          "references_column": "id"
        },
        ...
      ]
    },
    ...
  ],
  "summary": {
    "total_tables": 127,
    "total_columns": 1787,
    "total_rows": 1352
  }
}
```

## Database Connection

The script uses the following default credentials for local development:

- **Host**: localhost
- **Username**: root
- **Password**: (empty)
- **Database**: academixy_local

For production environments, update these credentials in the script.

## Error Handling

The script includes comprehensive error handling:

- Connection failures are reported with detailed error messages
- Query failures are caught and the script continues processing other tables
- All errors are returned in JSON format with timestamps

## Use Cases

1. **API Documentation**: Generate documentation of your database schema
2. **Database Analysis**: Understand table relationships and structure
3. **Development Tools**: Create schema visualization tools
4. **Testing**: Verify database structure in integration tests
5. **Migration Planning**: Analyze schema before database migrations

## Example: Using with JavaScript/TypeScript

```typescript
const response = await fetch('/api/schema.php');
const schema = await response.json();

// Find all tables with more than 1000 rows
const largeTable = schema.tables.filter(t => t.rows > 1000);

// Get foreign keys for a specific table
const userTableFKs = schema.tables
  .find(t => t.name === 'users')
  ?.foreign_keys;
```

## Performance Notes

- Initial load may take a few seconds depending on the number of tables
- The script queries information_schema which is read-only
- No modifications are made to the database
- Safe to run on production systems

## Troubleshooting

If you encounter errors:

1. **Connection Error**: Verify database credentials and that MySQL is running
2. **Permission Error**: Ensure the user has SELECT permissions on information_schema
3. **Definer Error**: The script handles definer-related issues automatically by setting SQL_MODE

## Security Considerations

- This script exposes database structure information
- Consider restricting access via authentication/authorization
- Do not expose on public-facing production servers without proper access control

## Updates and Modifications

To modify the connection parameters, edit the variables at the beginning of the script:

```php
$host = 'localhost';
$username = 'root';
$password = '';
$database = 'academixy_local';
```

---

**Created**: January 22, 2026  
**Version**: 1.0  
**Status**: Production Ready
