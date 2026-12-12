# 🚀 EXFIN Insight - Deployment Guide

## Production Deployment Checklist

### ✅ 1. Backend API Service Setup (Customer's Server)

```bash
# Clone the API service repository
git clone https://github.com/ferhatdeveloper/api_servis
cd api_servis

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
nano .env
```

**API Service Environment Variables:**
```env
# LOGO ERP Database
LOGO_DB_HOST=192.168.1.50
LOGO_DB_PORT=1433
LOGO_DB_USER=sa
LOGO_DB_PASSWORD=your-password
LOGO_DB_NAME=LOGO_001_2025

# NEBIM V3 Database
NEBIM_DB_HOST=192.168.1.51
NEBIM_DB_PORT=1433
NEBIM_DB_USER=sa
NEBIM_DB_PASSWORD=your-password
NEBIM_DB_NAME=NEBIM_V3_PROD

# API Configuration
API_PORT=8080
API_KEY=generate-secure-random-key-here
CORS_ORIGIN=https://your-exfin-domain.com

# Optional: WhatsApp/Telegram/Email/SMS
WHATSAPP_API_KEY=your-whatsapp-key
TELEGRAM_BOT_TOKEN=your-telegram-token
MAILGUN_API_KEY=your-mailgun-key
TWILIO_ACCOUNT_SID=your-twilio-sid
TWILIO_AUTH_TOKEN=your-twilio-token
```

**Start API Service:**
```bash
# Development
npm run dev

# Production (with PM2)
npm install -g pm2
pm2 start npm --name "exfin-api" -- start
pm2 save
pm2 startup
```

### ✅ 2. Frontend Configuration

```bash
# Clone EXFIN Insight repository
cd exfin-insight

# Copy environment template
cp .env.example .env

# Edit environment variables
nano .env
```

**Frontend Environment Variables:**
```env
# Supabase (Auto-configured)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

# Customer API Service
VITE_CUSTOMER_API_URL=http://192.168.1.100:8080/api
VITE_CUSTOMER_API_KEY=same-key-as-backend

# AI Services (Optional)
VITE_OPENAI_API_KEY=sk-proj-...
VITE_AI_PROVIDER=openai
```

### ✅ 3. Build and Deploy Frontend

```bash
# Install dependencies
npm install

# Build for production
npm run build

# Test build locally
npm run preview

# Deploy to Supabase/Vercel/Netlify
# Option 1: Supabase
supabase link --project-ref your-project-id
supabase functions deploy

# Option 2: Vercel
vercel --prod

# Option 3: Netlify
netlify deploy --prod
```

### ✅ 4. Database Migration (Supabase)

The database schema is automatically created. Run the initialization:

```bash
# Initialize demo user
curl -X POST http://your-domain.com/functions/v1/make-server-16fff41c/init-demo

# Test connection
curl -X POST http://your-domain.com/functions/v1/make-server-16fff41c/test-connection \
  -H "Authorization: Bearer YOUR_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "MSSQL",
    "host": "192.168.1.50",
    "port": 1433,
    "database": "LOGO_001_2025",
    "username": "sa",
    "password": "your-password"
  }'
```

### ✅ 5. Testing

**Test API Service:**
```bash
# Health check
curl http://192.168.1.100:8080/api/health

# Test query execution
curl -X POST http://192.168.1.100:8080/api/query/execute \
  -H "Authorization: Bearer your-api-key" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "SELECT TOP 5 CODE, DEFINITION_ FROM LG_CLCARD",
    "connectionId": "default",
    "timeout": 30000
  }'
```

**Test Frontend:**
1. Navigate to https://your-domain.com
2. Login with demo@exfin.com / demo123
3. Go to Reports → Select "Cari Hesap Analizi"
4. Click "Raporu Çalıştır"
5. Verify data is displayed
6. Test CSV/Excel export
7. Test AI Chat → "Son satışları göster"
8. Test Dashboard auto-refresh

### ✅ 6. Security Configuration

**Firewall Rules:**
```bash
# Allow API service only from frontend server
sudo ufw allow from FRONTEND_IP to any port 8080

# Restrict database access
sudo ufw allow from API_SERVER_IP to any port 1433
```

**HTTPS Setup (nginx):**
```nginx
server {
    listen 80;
    server_name api.your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl;
    server_name api.your-domain.com;

    ssl_certificate /etc/letsencrypt/live/api.your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.your-domain.com/privkey.pem;

    location /api {
        proxy_pass http://localhost:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### ✅ 7. Monitoring and Logs

**PM2 Monitoring:**
```bash
# View logs
pm2 logs exfin-api

# Monitor performance
pm2 monit

# Restart on crash
pm2 restart exfin-api
```

**Application Logs:**
```bash
# Frontend logs (Supabase)
supabase functions logs make-server-16fff41c

# Backend logs
tail -f /var/log/exfin-api/access.log
tail -f /var/log/exfin-api/error.log
```

## Architecture Diagram

```
┌─────────────────────┐
│   Browser           │
│   (User)            │
└──────┬──────────────┘
       │
       │ HTTPS
       │
┌──────▼──────────────────────────────┐
│   EXFIN Insight Frontend            │
│   (Supabase / Vercel / Netlify)     │
│   - React + Vite                    │
│   - Tailwind CSS v4                 │
│   - i18n (TR/EN/AR/CKB)             │
└──────┬──────────────────────────────┘
       │
       │ REST API
       │
┌──────▼──────────────────────────────┐
│   Supabase Backend                  │
│   - Edge Functions (Hono)           │
│   - PostgreSQL (kv_store)           │
│   - Auth (JWT)                      │
│   - Storage (Blobs)                 │
└──────┬──────────────────────────────┘
       │
       │ HTTP
       │
┌──────▼──────────────────────────────┐
│   Customer API Service              │
│   (On-Premise - api_servis)         │
│   - Node.js + Express               │
│   - SQL Query Executor              │
│   - MSSQL Client                    │
└──────┬──────────────────────────────┘
       │
       │ SQL
       │
┌──────▼──────────────────────────────┐
│   ERP Database                      │
│   - LOGO ERP (MSSQL)                │
│   - NEBIM V3 (MSSQL)                │
└─────────────────────────────────────┘
```

## Performance Optimization

### Frontend
- ✅ Code splitting with lazy loading
- ✅ Image optimization (WebP)
- ✅ Bundle size < 500KB gzipped
- ✅ Lighthouse score > 90

### Backend
- ✅ Connection pooling (max 100)
- ✅ Query timeout: 30s
- ✅ Rate limiting: 100 req/min
- ✅ Response caching (Redis optional)

### Database
- ✅ Indexed queries on LOGICALREF
- ✅ Query optimization (execution plan)
- ✅ Database statistics updated
- ✅ Connection timeout: 30s

## Troubleshooting

### Problem: API connection failed
**Solution:**
```bash
# Check API service status
pm2 status

# Check network connectivity
ping 192.168.1.100

# Check firewall
sudo ufw status

# Check logs
pm2 logs exfin-api
```

### Problem: Database query timeout
**Solution:**
```sql
-- Check long-running queries
SELECT TOP 10 * 
FROM sys.dm_exec_requests 
WHERE status = 'running'
ORDER BY total_elapsed_time DESC;

-- Add indexes
CREATE INDEX idx_clcard_code ON LG_CLCARD(CODE);
CREATE INDEX idx_invoice_date ON LG_INVOICE(DATE_);
```

### Problem: AI NL-to-SQL not working
**Solution:**
1. Check VITE_OPENAI_API_KEY is set correctly
2. Verify API key has credits
3. Fallback to pattern-based (no API required)
4. Check browser console for errors

## Support

- **Documentation:** https://docs.exfin.com
- **API Reference:** https://api.exfin.com/docs
- **GitHub Issues:** https://github.com/exfin/insight/issues
- **Email Support:** support@exfin.com

---

**✅ Deployment Complete!**

Your EXFIN Insight platform is now production-ready.

**Default Login:**
- Email: demo@exfin.com
- Password: demo123

**Features Enabled:**
- ✅ 190+ LOGO/NEBIM reports
- ✅ AI NL-to-SQL query generation
- ✅ Real-time dashboard refresh
- ✅ Multi-channel messaging (WhatsApp/Telegram/Email/SMS)
- ✅ CSV/Excel export
- ✅ Multi-language support (TR/EN/AR/Sorani)

**Next Steps:**
1. Create user accounts for your team
2. Configure ERP connections
3. Customize dashboards
4. Set up scheduled reports
5. Enable notifications
