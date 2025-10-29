// Usage Tracker for File Processor
const { createClient } = require("@supabase/supabase-js");
const {
  getPlanLimits,
  checkFileSize,
  checkRowLimit,
} = require("./plan-limits");

// Supabase configuration - centralized
const { supabaseUrl, supabaseKey } = require("../config/supabase");
const supabase = createClient(supabaseUrl, supabaseKey);

async function getUserByApiKey(apiKey) {
  try {
    if (!apiKey) {
      return {
        user: {
          id: "web_free_user",
          api_key: null,
          plan_tier: "free",
          email: null,
        },
        error: null,
      };
    }

    const { data, error } = await supabase
      .from("api_keys")
      .select("*, users(*)")
      .eq("api_key", apiKey)
      .eq("is_active", true)
      .single();

    if (error || !data) {
      return { user: null, error: "Invalid or inactive API key" };
    }

    return {
      user: {
        id: data.users?.id || data.user_id,
        api_key: apiKey,
        plan_tier: data.users?.plan_tier || data.plan_tier || "free",
        email: data.users?.email || null,
      },
      error: null,
    };
  } catch (error) {
    return { user: null, error: error.message };
  }
}

async function getCurrentUsage(userId, monthYear = null) {
  try {
    if (!monthYear) {
      const now = new Date();
      monthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}`;
    }

    const { data, error } = await supabase
      .from("usage_tracking")
      .select("*")
      .eq("user_id", userId)
      .eq("month_year", monthYear)
      .single();

    if (error || !data) {
      return {
        user_id: userId,
        month_year: monthYear,
        files_processed: 0,
        rows_processed: 0,
        api_requests: 0,
        total_cost: 0,
      };
    }

    return data;
  } catch (error) {
    return {
      user_id: userId,
      month_year: monthYear,
      files_processed: 0,
      rows_processed: 0,
      api_requests: 0,
      total_cost: 0,
    };
  }
}

async function checkUsageLimits(user, fileSizeBytes, estimatedRows) {
  try {
    const planLimits = getPlanLimits(user.plan_tier);
    const now = new Date();
    const monthYear = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;
    const currentUsage = await getCurrentUsage(user.id, monthYear);

    // Check file size
    const sizeCheck = checkFileSize(fileSizeBytes, planLimits);
    if (!sizeCheck.valid) {
      return { allowed: false, error: sizeCheck.message };
    }

    // Check file count limit
    if (planLimits.filesPerMonth !== null) {
      if (currentUsage.files_processed >= planLimits.filesPerMonth) {
        return {
          allowed: false,
          error: `Monthly file limit reached (${planLimits.filesPerMonth} files). Please upgrade.`,
          usage: currentUsage,
        };
      }
    }

    // Check row limit per file
    if (estimatedRows && planLimits.maxRowsPerFile) {
      const rowCheck = checkRowLimit(estimatedRows, planLimits);
      if (!rowCheck.valid) {
        return { allowed: false, error: rowCheck.message };
      }
    }

    // Check monthly row limit
    if (planLimits.maxRowsPerMonth !== null && estimatedRows) {
      const projectedTotalRows =
        (currentUsage.rows_processed || 0) + estimatedRows;
      if (projectedTotalRows > planLimits.maxRowsPerMonth) {
        return {
          allowed: false,
          error: `Monthly row limit would be exceeded. Current: ${
            currentUsage.rows_processed || 0
          }/${planLimits.maxRowsPerMonth} rows`,
          usage: currentUsage,
        };
      }
    }

    // Check API access
    if (user.api_key && !planLimits.apiAccess && user.plan_tier === "free") {
      return {
        allowed: false,
        error: "API access not available on free plan. Please upgrade.",
      };
    }

    // Check API request limit
    if (user.api_key && planLimits.apiRequestsPerMonth !== null) {
      if (currentUsage.api_requests >= planLimits.apiRequestsPerMonth) {
        return {
          allowed: false,
          error: `Monthly API request limit reached (${planLimits.apiRequestsPerMonth} requests)`,
          usage: currentUsage,
        };
      }
    }

    return { allowed: true, usage: currentUsage };
  } catch (error) {
    return { allowed: false, error: error.message };
  }
}

async function recordUsage(user, rowCount, cost = 0) {
  try {
    const now = new Date();
    const monthYear = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;
    const currentUsage = await getCurrentUsage(user.id, monthYear);

    const updateData = {
      user_id: user.id,
      month_year: monthYear,
      files_processed: (currentUsage.files_processed || 0) + 1,
      rows_processed: (currentUsage.rows_processed || 0) + rowCount,
      api_requests: user.api_key
        ? (currentUsage.api_requests || 0) + 1
        : currentUsage.api_requests || 0,
      total_cost: (currentUsage.total_cost || 0) + cost,
      last_updated: new Date().toISOString(),
    };

    const { data: existing } = await supabase
      .from("usage_tracking")
      .select("id")
      .eq("user_id", user.id)
      .eq("month_year", monthYear)
      .single();

    if (existing) {
      await supabase
        .from("usage_tracking")
        .update(updateData)
        .eq("id", existing.id);
    } else {
      await supabase.from("usage_tracking").insert({
        ...updateData,
        created_at: new Date().toISOString(),
      });
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

module.exports = {
  getUserByApiKey,
  getCurrentUsage,
  checkUsageLimits,
  recordUsage,
};
