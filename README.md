# NexaCommerce API
Production-Grade E-Commerce REST API designed for high-performance serverless deployment on **Vercel**.

## 🚀 Features
- **Serverless Architecture:** Fully optimized for serverless execution environments like Vercel (zero persistent database connections, lightweight packages).
- **Relational Storage:** Neon serverless PostgreSQL engine with robust schemas, constraints, and indexes.
- **Lightning-Fast Caching:** Upstash HTTP Redis caching layer for high-throughput GET queries (Products caching with TTL).
- **Safe Checkout & Inventory Locks:** Pessimistic locking mechanism to protect against stock overselling during simultaneous checkout attempts.
- **Secured Auth:** Double-token JWT authentication (15-minute Access Tokens, 7-day Refresh Tokens rotated securely via database comparison).
- **Role-Based Access Control (RBAC):** Strict endpoint protection for Admins, Sellers, and Customers.
- **Razorpay Payment Gateway:** Automated order creation, cryptographically secure signature verification, and automated refund management.
- **Secure Webhooks:** Verification of incoming webhook signatures from Razorpay using raw body parsing to protect against spoofing.
- **Security Protocols:** Strict rate limiters, Helmet headers, parameter pollution control, and cross-site scripting (XSS) cleansers.
- **Production Logging:** Colorized console logging in development and file logging (combined/error logs) in local environments via Winston.

---

## 📋 Prerequisites
Ensure you have the following installed on your system:
- **Node.js 20+**
- **npm** or **yarn**
- Accounts and credentials for:
  - **Neon Database** (PostgreSQL)
  - **Upstash** (Redis)
  - **Razorpay** (Merchant Dashboard)

---

## 🛠️ Local Setup Instructions
Follow these steps to run the API locally:

1. **Clone the repository and enter the directory:**
   ```bash
   git clone <repository-url>
   cd nexacommerce-api
   ```

2. **Copy the environment file:**
   ```bash
   cp .env.example .env
   ```
   Open the `.env` file and populate it with your database connection strings, API secrets, and Razorpay test credentials.

3. **Install Dependencies:**
   ```bash
   npm install
   ```

4. **Execute Database Migrations:**
   ```bash
   npm run migrate
   ```
   This reads `src/db/migrations.sql` and populates the schema in your Neon PostgreSQL database.

5. **Launch Local Server:**
   ```bash
   npm run dev
   ```
   The local server will start on port `5000` (http://localhost:5000).

---

## 🔒 Environment Variables

| Variable | Description | Example Value |
| :--- | :--- | :--- |
| `NODE_ENV` | Running Environment | `development` or `production` |
| `PORT` | Local hosting port | `5000` |
| `DATABASE_URL` | Neon PostgreSQL Connection String | `postgresql://user:password@host/dbname?sslmode=require` |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST API endpoint | `https://your-url.upstash.io` |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST auth token | `your-token` |
| `JWT_ACCESS_SECRET` | Secret key for signing Access Tokens | Minimum 32-character secure string |
| `JWT_REFRESH_SECRET` | Secret key for signing Refresh Tokens | Minimum 32-character secure string |
| `JWT_ACCESS_EXPIRES_IN` | Validity duration of Access Tokens | `15m` |
| `JWT_REFRESH_EXPIRES_IN`| Validity duration of Refresh Tokens | `7d` |
| `RAZORPAY_KEY_ID` | Razorpay Key ID | `rzp_test_xxxx` |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret | `your-razorpay-secret` |
| `RAZORPAY_WEBHOOK_SECRET`| Razorpay Webhook Secret for signature | `your-webhook-secret` |
| `CLIENT_URL` | Application Frontend URL for CORS | `https://yourfrontend.com` |
| `API_PREFIX` | Base URI Prefix | `/api/v1` |

---

## 🌐 API Reference

### Auth Module (`/api/v1/auth`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **POST** | `/register` | Public | Registers a new user, hashes password, returns JWT tokens |
| **POST** | `/login` | Public | Validates user password, generates secure JWT pair |
| **POST** | `/refresh-token` | Public | Validates refresh token and issues a rotated token pair |
| **POST** | `/logout` | Auth | Revokes and clears refresh token hashes from database |
| **GET** | `/me` | Auth | Retrieves user profile metadata of logged-in user |

### Users Module (`/api/v1/users`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **GET** | `/` | Admin | Fetches paginated, non-deleted user listing |
| **GET** | `/:id` | Admin | Fetches single user record by ID |
| **PATCH**| `/:id/role` | Admin | Updates user's access level (`customer`, `seller`, `admin`) |
| **DELETE**| `/:id` | Admin | Soft-deletes user record and clears active sessions |

### Products Module (`/api/v1/products`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **GET** | `/` | Public | Fetches paginated products list with category, search, and price filters (Cached 5m) |
| **GET** | `/:id` | Public | Fetches single product details (Cached 10m) |
| **POST** | `/` | Seller/Admin | Creates a product and registers it with 0 stock in inventory |
| **PATCH**| `/:id` | Seller/Admin | Updates product details and invalidates corresponding caches |
| **DELETE**| `/:id` | Seller/Admin | Soft-deletes product (`is_active = false`) and clears caches |

### Inventory Module (`/api/v1/inventory`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **GET** | `/:productId` | Auth | Retrieves net available quantity (`quantity - locked_quantity`) |
| **PATCH**| `/:productId` | Seller/Admin | Updates absolute stock value in inventory |
| **POST** | `/:productId/lock` | Auth | Lock stock units during checkout initialization |
| **POST** | `/:productId/unlock`| Auth | Releases locked stock units upon cancellation/timeout |

### Cart Module (`/api/v1/cart`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **GET** | `/` | Auth | Fetches logged-in user's cart items, product details, and subtotal |
| **POST** | `/add` | Auth | Adds a product to user's cart (checks stock availability) |
| **PATCH**| `/update` | Auth | Updates quantity of existing cart item |
| **DELETE**| `/remove/:productId`| Auth | Removes specified product from cart |
| **DELETE**| `/clear` | Auth | Empties the user's cart |

### Orders Module (`/api/v1/orders`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **POST** | `/` | Auth | Places an order, locks stock, clears cart, creates a Razorpay transaction |
| **GET** | `/` | Auth | Fetches log of logged-in user's orders |
| **GET** | `/all` | Admin | Fetches paginated list of all system orders |
| **GET** | `/:id` | Auth | Fetches single order with items (Authorized to owners/Admins) |
| **PATCH**| `/:id/status`| Admin | Modifies current order delivery/payment status |
| **POST** | `/:id/cancel`| Auth | Cancels order, unlocks inventory, updates order status |

### Payments Module (`/api/v1/payments`)
| Method | Route | Auth | Description |
| :--- | :--- | :--- | :--- |
| **POST** | `/create-order` | Auth | Generates standard Razorpay order for an order record |
| **POST** | `/verify` | Auth | Validates cryptographic signature, captures payment, locks stock permanently |
| **POST** | `/webhook` | Public | Receives status events (`payment.captured`, `payment.failed`, etc.) |
| **POST** | `/refund/:paymentId`| Admin | Triggers an immediate refund via Razorpay APIs and restores stock |

---

## 💳 Razorpay Integration Guide

### 1. Payment Flow Diagram
Below is the text representation of the end-to-end payment transaction:

```text
[ Client ]                   [ NexaCommerce API ]              [ Razorpay Gateway ]
    |                                 |                                 |
    |---- 1. POST /api/v1/orders ---->|                                 |
    |    (Lock Stock, Create Order)   |---- 2. Create Order API ------->|
    |                                 |<--- 3. Return razorpay_order_id |
    |<--- 4. Return Order Details ----|                                 |
    |                                                                   |
    |============= 5. Complete Payment on Frontend Client ==============|
    |                                                                   |
    |---- 6. POST /payments/verify -->|                                 |
    |    (Signature HMAC Check)       |---- 7. Confirm transaction ---->|
    |                                 |     (Permanent Stock Deduction) |
    |<--- 8. Returns Payment Receipt -|                                 |
    |                                                                   |
    |                                                                   |
    |                     === ASYNC REDUNDANCY ===                      |
    |                                                                   |
    |                                 |<--- 9. Direct Webhook capture --|
    |                                 |     (Verify Webhook HMAC)       |
```

### 2. Using Test Keys
1. Switch to **Test Mode** on your Razorpay Dashboard.
2. Generate a **Key ID** and **Key Secret** in Settings > API Keys.
3. Configure the webhook endpoint in the Webhooks tab:
   - Webhook URL: `https://your-domain.vercel.app/api/v1/payments/webhook`
   - Active Events: `payment.captured`, `payment.failed`, `refund.processed`
   - Secret: Enter a strong random secret and paste it as `RAZORPAY_WEBHOOK_SECRET` in your server environment variables.

---

## ☁️ Deployment to Vercel

### 1. Provider Setup (Free Tier Recommended)
- **Database:** Create a free PostgreSQL instance on [Neon.tech](https://neon.tech) and fetch your connection string.
- **Cache:** Create a free serverless Redis cluster on [Upstash](https://upstash.com) and fetch your REST URL and token.

### 2. Deploy Command
To deploy this API directly using Vercel CLI:
```bash
# Log in to Vercel
vercel login

# Deploy draft to dev/preview environment
vercel

# Deploy to production server
vercel --prod
```

### 3. Vercel Console Configurations
Make sure to add all environment variables listed in the **Environment Variables** section to your Vercel Project Settings > **Environment Variables** panel.

---

## 📝 License
This project is licensed under the MIT License.
