// Get database schema
const { createClient } = require("@supabase/supabase-js");

// Supabase configuration - centralized
const { supabaseUrl, supabaseKey } = require("./config/supabase");
const supabase = createClient(supabaseUrl, supabaseKey);

const config = {
  api: {
    bodyParser: true,
  },
};

async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  try {
    // Get one record to see the actual column names
    const { data: sampleData, error: selectError } = await supabase
      .from("outlets")
      .select("*")
      .limit(1);

    if (selectError) {
      return res.status(500).json({
        error: "Failed to get sample data",
        message: selectError.message,
      });
    }

    const actualColumns =
      sampleData && sampleData[0] ? Object.keys(sampleData[0]) : [];

    res.status(200).json({
      success: true,
      actualColumns: actualColumns,
      sampleData: sampleData[0],
    });
  } catch (error) {
    res.status(500).json({
      error: "Test failed",
      message: error.message,
      stack: error.stack,
    });
  }
}

module.exports = handler;
module.exports.config = config;
