// API Key Management Endpoint
// Allows users to create, list, and manage API keys
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

// Supabase configuration - centralized
const { supabaseUrl, supabaseKey } = require("./config/supabase");
const supabase = createClient(supabaseUrl, supabaseKey);

const config = {
  api: {
    bodyParser: true,
  },
};

// CORS middleware function
function setCORSHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "POST, GET, OPTIONS, PUT, DELETE"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, Accept, Origin, Cache-Control, X-API-Key"
  );
  res.setHeader("Access-Control-Max-Age", "86400");
  res.setHeader("Access-Control-Allow-Credentials", "false");
}

/**
 * Generate a secure API key
 * @returns {string} API key in format: fp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
 */
function generateApiKey() {
  const randomBytes = crypto.randomBytes(32);
  const key = randomBytes.toString("hex");
  return `fp_${key}`;
}

/**
 * Get user ID from API key (for authorization)
 */
async function getUserIdFromApiKey(apiKey) {
  try {
    const { data, error } = await supabase
      .from("api_keys")
      .select("user_id")
      .eq("api_key", apiKey)
      .eq("is_active", true)
      .single();

    if (error || !data) return null;
    return data.user_id;
  } catch (error) {
    return null;
  }
}

// Main API handler
async function handler(req, res) {
  setCORSHeaders(res);

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  try {
    // POST - Create new API key
    if (req.method === "POST") {
      const { userId, planTier, description } = req.body;

      if (!userId || !planTier) {
        return res.status(400).json({
          error: "Missing required fields",
          message: "userId and planTier are required",
        });
      }

      // Generate API key
      const apiKey = generateApiKey();
      const keyHash = crypto.createHash("sha256").update(apiKey).digest("hex");

      // Insert into database
      const { data, error } = await supabase
        .from("api_keys")
        .insert({
          user_id: userId,
          api_key: apiKey,
          key_hash: keyHash,
          plan_tier: planTier,
          description: description || "API Key",
          is_active: true,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        throw error;
      }

      return res.status(201).json({
        success: true,
        message: "API key created successfully",
        data: {
          apiKey: apiKey, // Return the plain key only once
          id: data.id,
          userId: data.user_id,
          planTier: data.plan_tier,
          description: data.description,
          createdAt: data.created_at,
          warning:
            "Store this API key securely. You won't be able to see it again!",
        },
      });
    }

    // GET - List API keys (requires authorization)
    if (req.method === "GET") {
      const authHeader = req.headers.authorization || req.headers["x-api-key"];
      const apiKey = authHeader
        ? authHeader.replace("Bearer ", "").replace("ApiKey ", "").trim()
        : null;

      if (!apiKey) {
        return res.status(401).json({
          error: "Unauthorized",
          message: "API key required",
        });
      }

      // Get user ID from API key
      const userId = await getUserIdFromApiKey(apiKey);
      if (!userId) {
        return res.status(401).json({
          error: "Invalid API key",
        });
      }

      const { data, error } = await supabase
        .from("api_keys")
        .select("id, api_key, plan_tier, description, is_active, created_at")
        .eq("user_id", userId);

      if (error) {
        throw error;
      }

      // Mask API keys for security (show only first and last 8 characters)
      const maskedKeys = data.map((key) => ({
        ...key,
        api_key: key.api_key
          ? `${key.api_key.substring(0, 8)}...${key.api_key.substring(
              key.api_key.length - 8
            )}`
          : null,
      }));

      return res.status(200).json({
        success: true,
        keys: maskedKeys,
      });
    }

    // DELETE - Deactivate API key
    if (req.method === "DELETE") {
      const authHeader = req.headers.authorization || req.headers["x-api-key"];
      const apiKey = authHeader
        ? authHeader.replace("Bearer ", "").replace("ApiKey ", "").trim()
        : null;

      if (!apiKey) {
        return res.status(401).json({
          error: "Unauthorized",
          message: "API key required",
        });
      }

      const { keyId } = req.body || req.query;

      if (!keyId) {
        return res.status(400).json({
          error: "Missing keyId",
        });
      }

      // Get user ID from API key
      const userId = await getUserIdFromApiKey(apiKey);
      if (!userId) {
        return res.status(401).json({
          error: "Invalid API key",
        });
      }

      // Verify key belongs to user and deactivate
      const { data, error } = await supabase
        .from("api_keys")
        .update({ is_active: false, revoked_at: new Date().toISOString() })
        .eq("id", keyId)
        .eq("user_id", userId)
        .select()
        .single();

      if (error || !data) {
        return res.status(404).json({
          error: "API key not found or access denied",
        });
      }

      return res.status(200).json({
        success: true,
        message: "API key deactivated",
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Error managing API keys:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
}

module.exports = handler;
module.exports.config = config;
