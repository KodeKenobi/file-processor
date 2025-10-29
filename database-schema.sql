-- File Processor Monetization Database Schema
-- Run this SQL in your Supabase SQL Editor to create the necessary tables

-- Table: users
-- Stores user account information and plan tiers
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    plan_tier VARCHAR(50) NOT NULL DEFAULT 'free',
    -- Plan tiers: 'free', 'pay_per_use', 'starter', 'professional', 'business', 'enterprise'
    
    -- Subscription information
    subscription_status VARCHAR(50) DEFAULT 'active',
    -- Status: 'active', 'cancelled', 'expired', 'trial'
    
    subscription_started_at TIMESTAMP WITH TIME ZONE,
    subscription_ends_at TIMESTAMP WITH TIME ZONE,
    
    -- Billing information
    stripe_customer_id VARCHAR(255),
    payment_method VARCHAR(50),
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_plan_tier CHECK (
        plan_tier IN ('free', 'pay_per_use', 'starter', 'professional', 'business', 'enterprise')
    )
);

-- Table: api_keys
-- Stores API keys for authenticated access
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- API key (store plain text for validation, but also hash for security)
    api_key VARCHAR(100) UNIQUE NOT NULL,
    key_hash VARCHAR(64) NOT NULL, -- SHA256 hash for security
    
    -- Plan tier at time of key creation (for historical tracking)
    plan_tier VARCHAR(50) NOT NULL,
    
    -- Key metadata
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    
    -- Usage tracking
    last_used_at TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    revoked_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT valid_plan_tier CHECK (
        plan_tier IN ('free', 'pay_per_use', 'starter', 'professional', 'business', 'enterprise')
    )
);

-- Table: usage_tracking
-- Tracks usage per user per month for billing and limit enforcement
CREATE TABLE IF NOT EXISTS usage_tracking (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Month/Year tracking (format: 'YYYY-MM')
    month_year VARCHAR(7) NOT NULL,
    
    -- Usage metrics
    files_processed INTEGER DEFAULT 0,
    rows_processed INTEGER DEFAULT 0,
    api_requests INTEGER DEFAULT 0,
    
    -- Billing metrics (for pay-per-use)
    total_cost DECIMAL(10, 2) DEFAULT 0.00,
    currency VARCHAR(3) DEFAULT 'USD',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Unique constraint: one record per user per month
    UNIQUE(user_id, month_year)
);

-- Table: transactions
-- Records individual transactions for pay-per-use and plan upgrades
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Transaction type
    type VARCHAR(50) NOT NULL,
    -- Types: 'pay_per_use', 'subscription', 'upgrade', 'refund'
    
    -- Amount
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    
    -- Payment processing
    stripe_payment_intent_id VARCHAR(255),
    payment_status VARCHAR(50) DEFAULT 'pending',
    -- Status: 'pending', 'succeeded', 'failed', 'refunded'
    
    -- Transaction details
    description TEXT,
    metadata JSONB,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT valid_type CHECK (
        type IN ('pay_per_use', 'subscription', 'upgrade', 'refund')
    ),
    CONSTRAINT valid_status CHECK (
        payment_status IN ('pending', 'succeeded', 'failed', 'refunded')
    )
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_api_key ON api_keys(api_key);
CREATE INDEX IF NOT EXISTS idx_api_keys_is_active ON api_keys(is_active);
CREATE INDEX IF NOT EXISTS idx_usage_tracking_user_month ON usage_tracking(user_id, month_year);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(payment_status);

-- Row Level Security (RLS) Policies
-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

-- Policies for users table
-- Users can only read their own data
CREATE POLICY "Users can view own data" ON users
    FOR SELECT USING (auth.uid()::text = id::text);

-- Policies for api_keys table
-- Users can only view their own API keys
CREATE POLICY "Users can view own API keys" ON api_keys
    FOR SELECT USING (auth.uid()::text = user_id::text);

-- Service role can do everything (for backend API)
-- This is handled by service_role key, no policy needed

-- Helper function to get or create usage tracking record
CREATE OR REPLACE FUNCTION get_or_create_usage_tracking(
    p_user_id UUID,
    p_month_year VARCHAR(7)
) RETURNS usage_tracking AS $$
DECLARE
    result usage_tracking;
BEGIN
    -- Try to get existing record
    SELECT * INTO result
    FROM usage_tracking
    WHERE user_id = p_user_id AND month_year = p_month_year;
    
    -- If not found, create it
    IF result IS NULL THEN
        INSERT INTO usage_tracking (user_id, month_year)
        VALUES (p_user_id, p_month_year)
        RETURNING * INTO result;
    END IF;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON TABLE users IS 'Stores user account information and subscription plans';
COMMENT ON TABLE api_keys IS 'Stores API keys for authenticated API access';
COMMENT ON TABLE usage_tracking IS 'Tracks monthly usage per user for limit enforcement';
COMMENT ON TABLE transactions IS 'Records all financial transactions';

