// Centralized Supabase Configuration
// Reads from environment variables with fallbacks for local development
//
// PRODUCTION (Vercel):
//   - Set environment variables in Vercel Dashboard
//   - Settings → Environment Variables → Add:
//     * SUPABASE_URL
//     * SUPABASE_SERVICE_ROLE_KEY
//   - Vercel automatically provides these via process.env
//
// LOCAL DEVELOPMENT:
//   - Create .env.local file in project root
//   - Add: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
//   - This file is gitignored and won't be committed

// Check if we're in production (Vercel sets VERCEL=1 automatically)
const isProduction =
  process.env.VERCEL === "1" || process.env.NODE_ENV === "production";

// Get environment variables
const supabaseUrl =
  process.env.SUPABASE_URL ||
  (isProduction ? null : "https://tphpqptsskwnjtlsgrwj.supabase.co"); // Fallback only for local dev

const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  (isProduction
    ? null
    : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwaHBxcHRzc2t3bmp0bHNncndqIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1Njg4MzgwNiwiZXhwIjoyMDcyNDU5ODA2fQ.jc4SR2v3HIBGUMHQDYE9BcAzbo8PGkUDWFmNr2eSN4s"); // Fallback only for local dev

// In production, environment variables MUST be set
if (isProduction && (!supabaseUrl || !supabaseKey)) {
  throw new Error(
    "❌ PRODUCTION ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set as environment variables in Vercel Dashboard.\n" +
      "Go to: Vercel Dashboard → Your Project → Settings → Environment Variables"
  );
}

// Warn in production if somehow using defaults (shouldn't happen due to check above)
if (
  isProduction &&
  (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
) {
  console.error(
    "⚠️  WARNING: Missing environment variables in production. Set them in Vercel Dashboard."
  );
}

module.exports = {
  supabaseUrl,
  supabaseKey,
};
