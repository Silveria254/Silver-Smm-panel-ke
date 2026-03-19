const express = require('express');
const mysql = require('mysql2');
const bodyParser = require('body-parser');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// ---------------------------------------------
// DATABASE CONNECTION (MySQL)
// ---------------------------------------------
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'smm_panel_db'
});

db.getConnection((err, connection) => {
    if (err) {
        console.error('Database connection failed:', err.stack);
        return;
    }
    console.log('Connected to database.');
    connection.release();
});

// ---------------------------------------------
// SAMPLE API INTEGRATION (Connect to Provider)
// ---------------------------------------------
// This function sends an order to your supplier/-provider
async function sendOrderToProvider(serviceId, link, quantity) {
    const providerUrl = process.env.PROVIDER_URL;
    const providerKey = process.env.PROVIDER_KEY;

    if (!providerUrl || !providerKey) {
        throw new Error('Provider credentials not set in .env file');
    }

    try {
        const response = await axios.post(providerUrl, {
            key: providerKey,
            action: 'add',
            service: serviceId,
            link: link,
            quantity: quantity
        });
        
        return response.data; // Returns order ID from provider
    } catch (error) {
        console.error('Provider API Error:', error.message);
        throw error;
    }
}

// ---------------------------------------------
// ROUTES
// ---------------------------------------------

// 1. Home Route
app.get('/', (req, res) => {
    res.send('<h1>SMM Panel Backend is Running</h1><p>Use API endpoints to manage orders.</p>');
});

// 2. Get Services (Example)
app.get('/api/services', (req, res) => {
    const sql = "SELECT * FROM services WHERE status = 'active'";
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// 3. Create Order (Example)
app.post('/api/order', async (req, res) => {
    const { user_id, service_id, link, quantity } = req.body;

    // Basic Validation
    if (!user_id || !service_id || !link || !quantity) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        // Step 1: Check price/deduct balance (Logic needed here)
        // const price = calculatePrice(service_id, quantity);
        // await deductBalance(user_id, price);

        // Step 2: Send order to provider
        const providerResponse = await sendOrderToProvider(service_id, link, quantity);
        
        // Step 3: Save order to local database
        const orderSql = "INSERT INTO orders (user_id, service_id, link, quantity, status, provider_order_id) VALUES (?, ?, ?, ?, 'pending', ?)";
        db.query(orderSql, [user_id, service_id, link, quantity, providerResponse.order], (err, result) => {
            if (err) return res.status(500).json({ error: 'Failed to save order locally' });
            
            res.status(201).json({
                message: 'Order placed successfully',
                order_id: result.insertId,
                provider_data: providerResponse
            });
        });

    } catch (error) {
        res.status(500).json({ error: 'Order failed: ' + error.message });
    }
});

// ---------------------------------------------
// START SERVER
// ---------------------------------------------
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});