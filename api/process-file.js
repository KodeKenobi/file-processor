// Generic File Processor API with Monetization
// Processes Excel/CSV files from Supabase Storage URLs
// Returns processed JSON data (no database storage)
// Supports any file structure - no fixed headers
const { createClient } = require("@supabase/supabase-js");
const XLSX = require("xlsx");
const csv = require("csv-parser");
const {
  getUserByApiKey,
  checkUsageLimits,
  recordUsage,
} = require("./utils/usage-tracker");
const {
  getPlanLimits,
  calculatePayPerUseCost,
  checkRowLimit,
} = require("./utils/plan-limits");

// Supabase configuration - centralized
const { supabaseUrl, supabaseKey } = require("./config/supabase");
const supabase = createClient(supabaseUrl, supabaseKey);

// Configure API route for Vercel
const config = {
  api: {
    bodyParser: true,
  },
};

// Helper function to convert headers to clean snake_case keys
function toSnakeCase(str) {
  return str
    .toString()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .replace(/([A-Z])/g, "_$1")
    .toLowerCase()
    .replace(/^_/, "")
    .replace(/_+/g, "_");
}

// Generic function to clean and normalize data - works with any structure
function cleanRowData(row, headers) {
  const cleanedRow = {};

  headers.forEach((header, index) => {
    const key = toSnakeCase(header);
    let value = row[index] !== undefined ? row[index] : row[header] || null;

    // Clean up the value
    if (typeof value === "string") {
      value = value.trim();
      if (
        value === "" ||
        value === "null" ||
        value === "undefined" ||
        value === "N/A"
      ) {
        value = null;
      }
    }

    // Try to auto-detect numeric values
    if (value !== null && typeof value === "string" && value !== "") {
      // Check if it's a number
      if (!isNaN(value) && !isNaN(parseFloat(value))) {
        // Check if it should be float or int
        if (value.includes(".")) {
          value = parseFloat(value);
        } else {
          const num = parseInt(value);
          // Only convert if it's a reasonable integer (not a huge number that might be an ID)
          if (Math.abs(num) < 1e15) {
            value = num;
          }
        }
      }
    }

    cleanedRow[key] = value;
  });

  return cleanedRow;
}

// Function to process XLSX file from URL
async function processXLSXFromUrl(fileUrl) {
  try {
    // Extract file path from URL
    const urlParts = fileUrl.split("/storage/v1/object/public/");
    if (urlParts.length !== 2) {
      throw new Error("Invalid Supabase Storage URL format");
    }

    const filePath = urlParts[1];
    const pathParts = filePath.split("/");
    const bucketName = pathParts[0];
    const fileName = pathParts.slice(1).join("/");

    // Download file using Supabase client
    const { data, error } = await supabase.storage
      .from(bucketName)
      .download(fileName);

    if (error) {
      throw new Error(`Failed to download file: ${error.message}`);
    }

    const arrayBuffer = await data.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    if (jsonData.length === 0) {
      throw new Error("No data found in the file");
    }

    const headers = jsonData[0].map((h) => (h ? h.toString() : ""));
    const rows = jsonData.slice(1);

    return { headers, rows, fileSize: arrayBuffer.byteLength };
  } catch (error) {
    throw new Error(`Error processing XLSX file: ${error.message}`);
  }
}

// Function to process CSV file from URL
async function processCSVFromUrl(fileUrl) {
  try {
    // Extract file path from URL
    const urlParts = fileUrl.split("/storage/v1/object/public/");
    if (urlParts.length !== 2) {
      throw new Error("Invalid Supabase Storage URL format");
    }

    const filePath = urlParts[1];
    const pathParts = filePath.split("/");
    const bucketName = pathParts[0];
    const fileName = pathParts.slice(1).join("/");

    // Download file using Supabase client
    const { data, error } = await supabase.storage
      .from(bucketName)
      .download(fileName);

    if (error) {
      throw new Error(`Failed to download file: ${error.message}`);
    }

    const text = await data.text();
    const fileSize = new TextEncoder().encode(text).length;

    // Better CSV parsing using csv-parser approach
    const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
    if (lines.length === 0) {
      throw new Error("No data found in the file");
    }

    // Parse first line as headers
    const headerLine = lines[0];
    const headers = headerLine
      .split(",")
      .map((h) => h.trim().replace(/^"|"$/g, ""))
      .map((h) => (h ? h.toString() : ""));

    // Parse remaining lines as rows
    const rows = lines.slice(1).map((line) => {
      // Simple CSV parsing (handles quoted values)
      const row = [];
      let current = "";
      let inQuotes = false;

      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
          row.push(current.trim());
          current = "";
        } else {
          current += char;
        }
      }
      row.push(current.trim()); // Add last field

      return row;
    });

    return { headers, rows, fileSize };
  } catch (error) {
    throw new Error(`Error processing CSV file: ${error.message}`);
  }
}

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
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Content-Length, Content-Type"
  );
}

// Main API handler
async function handler(req, res) {
  // Set CORS headers first
  setCORSHeaders(res);

  // Handle preflight OPTIONS request
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // Extract API key from headers
    const authHeader =
      req.headers.authorization ||
      req.headers["x-api-key"] ||
      req.headers["x-api-token"];
    const apiKey = authHeader
      ? authHeader.replace("Bearer ", "").replace("ApiKey ", "").trim()
      : null;

    // Get user by API key (or default to free tier for web interface)
    const { user, error: userError } = await getUserByApiKey(apiKey);
    if (userError && apiKey) {
      return res.status(401).json({
        error: "Authentication failed",
        message: userError,
      });
    }

    // Get plan limits
    const planLimits = getPlanLimits(user.plan_tier);
    console.log(`User: ${user.id}, Plan: ${planLimits.name}`);

    // Validate content type
    if (!req.headers["content-type"]?.includes("application/json")) {
      return res.status(400).json({
        error: "This API accepts JSON with fileUrl, fileName, and fileType.",
      });
    }

    const body = req.body;
    const { fileUrl, fileName, fileType } = body;

    if (!fileUrl) {
      return res.status(400).json({
        error: "fileUrl is required. Please provide a Supabase Storage URL.",
      });
    }

    // Process the file based on type
    let headers, rows, fileSize;
    const fileExtension = fileType || fileName?.split(".").pop()?.toLowerCase();

    if (fileExtension === "xlsx") {
      ({ headers, rows, fileSize } = await processXLSXFromUrl(fileUrl));
    } else if (fileExtension === "csv") {
      ({ headers, rows, fileSize } = await processCSVFromUrl(fileUrl));
    } else {
      return res.status(400).json({
        error: "Invalid file type. Please upload XLSX or CSV files only.",
      });
    }

    console.log(
      `Processing ${rows.length} rows with ${headers.length} columns, ${(
        fileSize /
        1024 /
        1024
      ).toFixed(2)}MB`
    );

    // Check usage limits BEFORE processing (saves compute resources)
    const usageCheck = await checkUsageLimits(user, fileSize, rows.length);
    if (!usageCheck.allowed) {
      return res.status(403).json({
        error: "Usage limit exceeded",
        message: usageCheck.error,
        plan: planLimits.name,
        usage: usageCheck.usage || null,
      });
    }

    // Check row limit
    const rowCheck = checkRowLimit(rows.length, planLimits);
    if (!rowCheck.valid) {
      return res.status(403).json({
        error: "Row limit exceeded",
        message: rowCheck.message,
        plan: planLimits.name,
        rows: rows.length,
        limit: planLimits.maxRowsPerFile,
      });
    }

    // Process all rows into clean JSON format
    const processedData = rows.map((row) => cleanRowData(row, headers));

    // Calculate cost for pay-per-use plans
    let cost = 0;
    if (user.plan_tier === "pay_per_use") {
      cost = calculatePayPerUseCost(rows.length, 1);
      console.log(`Pay-per-use cost: $${cost.toFixed(2)}`);
    }

    // Record usage after successful processing
    const usageResult = await recordUsage(user, rows.length, cost);
    if (!usageResult.success) {
      console.error("Warning: Failed to record usage:", usageResult.error);
      // Continue anyway - don't fail the request if usage tracking fails
    }

    // Return processed data (NO DATABASE STORAGE)
    res.status(200).json({
      success: true,
      message: "File processed successfully",
      data: {
        fileName: fileName || "file.xlsx",
        totalRows: rows.length,
        totalColumns: headers.length,
        headers: headers.map((h) => ({
          original: h,
          key: toSnakeCase(h),
        })),
        rows: processedData,
        processedAt: new Date().toISOString(),
      },
      summary: {
        fileSize: fileSize,
        fileSizeMB: (fileSize / 1024 / 1024).toFixed(2),
        totalRows: rows.length,
        totalColumns: headers.length,
      },
      ...(user.plan_tier === "pay_per_use" && {
        billing: {
          cost: cost,
          currency: "USD",
          rows: rows.length,
          rate: planLimits.pricing,
        },
      }),
    });
  } catch (error) {
    console.error("Error processing file:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
}

module.exports = handler;
module.exports.config = config;
