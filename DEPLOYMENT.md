# Production Deployment Guide

## 🔒 Environment Variables Setup

### For Vercel Production Deployment:

**Vercel automatically provides environment variables** to your serverless functions via `process.env`. You need to set them in the Vercel Dashboard.

### Step-by-Step:

1. **Go to Vercel Dashboard**

   - Visit: https://vercel.com/dashboard
   - Select your project

2. **Navigate to Settings**

   - Click on your project
   - Go to **Settings** tab
   - Click **Environment Variables** in the sidebar

3. **Add Environment Variables**

   Add these two variables:

   | Key                         | Value                                      | Environment                      |
   | --------------------------- | ------------------------------------------ | -------------------------------- |
   | `SUPABASE_URL`              | `https://tphpqptsskwnjtlsgrwj.supabase.co` | Production, Preview, Development |
   | `SUPABASE_SERVICE_ROLE_KEY` | Your service role key                      | Production, Preview, Development |

4. **Select Environments**

   - Check all: **Production**, **Preview**, **Development**
   - Click **Save**

5. **Redeploy**
   - After adding env vars, you may need to trigger a new deployment
   - Go to **Deployments** tab
   - Click **Redeploy** on the latest deployment (optional - new deployments automatically use new env vars)

### ⚠️ Important Notes:

- **Environment variables are encrypted** in Vercel
- They're **only available server-side** (never exposed to the browser)
- **No `NEXT_PUBLIC_` prefix needed** - this is serverless functions, not Next.js
- Each environment (Production/Preview/Development) can have different values
- You can also set them via Vercel CLI (see below)

### Using Vercel CLI:

```bash
# Install Vercel CLI (if not installed)
npm i -g vercel

# Login to Vercel
vercel login

# Set environment variables
vercel env add SUPABASE_URL
vercel env add SUPABASE_SERVICE_ROLE_KEY

# Deploy
vercel --prod
```

## 🧪 Testing Environment Variables

After deployment, you can verify environment variables are set correctly by:

1. Check function logs in Vercel Dashboard
2. The config file will throw an error if env vars are missing in production

## 🔄 Local Development

For local development, use `.env.local`:

```bash
# .env.local (already created)
SUPABASE_URL=https://tphpqptsskwnjtlsgrwj.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_key_here
NODE_ENV=development
```

**Note:** `.env.local` is gitignored and won't be committed.

## 📋 Checklist Before Deploying:

- [ ] Environment variables set in Vercel Dashboard
- [ ] Selected all environments (Production, Preview, Development)
- [ ] Variables saved successfully
- [ ] Code uses `api/config/supabase.js` (✅ Already done)
- [ ] Test deployment in Preview environment first
- [ ] Verify logs show no warnings about missing env vars

## 🚀 Quick Deploy:

```bash
# If using Git integration (recommended)
git push origin main

# Or manual deploy
vercel --prod
```

## 🔍 Troubleshooting:

**Problem:** Functions fail with "Missing environment variables" error

**Solution:**

1. Check Vercel Dashboard → Settings → Environment Variables
2. Ensure variables are set for the correct environment (Production/Preview/Development)
3. Redeploy after adding variables
4. Check function logs in Vercel Dashboard

**Problem:** Functions work locally but fail in production

**Solution:**

1. Environment variables are NOT automatically copied from `.env.local` to Vercel
2. You MUST set them manually in Vercel Dashboard
3. Each environment needs its own set of variables
