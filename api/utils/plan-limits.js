// Plan Limits Configuration for File Processor
const PLAN_LIMITS = {
  free: {
    name: "Free",
    filesPerMonth: 1,
    maxRowsPerFile: 1000,
    maxRowsPerMonth: 1000,
    maxFileSizeMB: 2,
    apiAccess: false, // Web only
  },
  pay_per_use: {
    name: "Pay Per Use",
    filesPerMonth: null, // Unlimited
    maxRowsPerFile: null,
    maxRowsPerMonth: null,
    maxFileSizeMB: null,
    apiAccess: true,
    pricing: {
      perFile: 0.5, // $0.50 per file
      per1000Rows: 0.05, // $0.05 per 1000 rows
      minimumCharge: 5.0, // $5 minimum
    },
  },
  starter: {
    name: "Starter",
    filesPerMonth: 50,
    maxRowsPerFile: 10000,
    maxRowsPerMonth: 50000,
    maxFileSizeMB: 20,
    apiAccess: true,
    apiRequestsPerMonth: 500,
    pricePerMonth: 19,
  },
  professional: {
    name: "Professional",
    filesPerMonth: 200,
    maxRowsPerFile: 50000,
    maxRowsPerMonth: 500000,
    maxFileSizeMB: 50,
    apiAccess: true,
    apiRequestsPerMonth: 2000,
    pricePerMonth: 79,
  },
  business: {
    name: "Business",
    filesPerMonth: 500,
    maxRowsPerFile: null, // No per-file limit
    maxRowsPerMonth: 2000000, // 2M rows
    maxFileSizeMB: 100,
    apiAccess: true,
    apiRequestsPerMonth: null, // Unlimited
    pricePerMonth: 199,
  },
  enterprise: {
    name: "Enterprise",
    filesPerMonth: null, // Unlimited
    maxRowsPerFile: null,
    maxRowsPerMonth: null, // Unlimited
    maxFileSizeMB: null,
    apiAccess: true,
    apiRequestsPerMonth: null,
    pricePerMonth: null, // Custom
  },
};

function getPlanLimits(planTier) {
  if (!planTier) return PLAN_LIMITS.free;
  const normalized = planTier.toLowerCase().replace(/[_-]/g, "_");
  return PLAN_LIMITS[normalized] || PLAN_LIMITS.free;
}

function checkFileSize(fileSizeBytes, planLimits) {
  if (!planLimits.maxFileSizeMB) return { valid: true };
  const fileSizeMB = fileSizeBytes / (1024 * 1024);
  if (fileSizeMB > planLimits.maxFileSizeMB) {
    return {
      valid: false,
      message: `File size (${fileSizeMB.toFixed(2)}MB) exceeds plan limit of ${
        planLimits.maxFileSizeMB
      }MB`,
    };
  }
  return { valid: true };
}

function checkRowLimit(rowCount, planLimits) {
  if (!planLimits.maxRowsPerFile) return { valid: true };
  if (rowCount > planLimits.maxRowsPerFile) {
    return {
      valid: false,
      message: `File has ${rowCount} rows, exceeding plan limit of ${planLimits.maxRowsPerFile} rows per file`,
    };
  }
  return { valid: true };
}

function calculatePayPerUseCost(rowCount, numFiles = 1) {
  const limits = PLAN_LIMITS.pay_per_use;
  let cost = numFiles * limits.pricing.perFile;
  cost += Math.ceil(rowCount / 1000) * limits.pricing.per1000Rows;
  if (cost < limits.pricing.minimumCharge) {
    cost = limits.pricing.minimumCharge;
  }
  return cost;
}

module.exports = {
  PLAN_LIMITS,
  getPlanLimits,
  checkFileSize,
  checkRowLimit,
  calculatePayPerUseCost,
};
