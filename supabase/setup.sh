#!/bin/bash

# SalesDojo Database Setup Script
# Run this to set up the database tables and seed data

echo "🥊 SalesDojo Database Setup"
echo "=========================="
echo ""

# Check if SUPABASE_DB_URL is set
if [ -z "$SUPABASE_DB_URL" ]; then
  echo "❌ SUPABASE_DB_URL not set"
  echo ""
  echo "To get your database URL:"
  echo "1. Go to https://supabase.com/dashboard"
  echo "2. Select your project"
  echo "3. Go to Settings > Database"
  echo "4. Copy the 'Connection string' (URI format)"
  echo ""
  echo "Then run:"
  echo "  export SUPABASE_DB_URL='postgres://...' "
  echo "  ./supabase/setup.sh"
  echo ""
  echo "Or run SQL manually in Supabase Dashboard > SQL Editor"
  exit 1
fi

# Check for psql
if ! command -v psql &> /dev/null; then
  echo "❌ psql not found. Install PostgreSQL client or run SQL manually."
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "📦 Running schema.sql..."
psql "$SUPABASE_DB_URL" -f "$SCRIPT_DIR/schema.sql"

if [ $? -ne 0 ]; then
  echo "❌ Schema creation failed"
  exit 1
fi

echo "🌱 Running seed.sql..."
psql "$SUPABASE_DB_URL" -f "$SCRIPT_DIR/seed.sql"

if [ $? -ne 0 ]; then
  echo "❌ Seed data insertion failed"
  exit 1
fi

echo ""
echo "✅ Database setup complete!"
echo ""
echo "Your scenarios are now in the database."
