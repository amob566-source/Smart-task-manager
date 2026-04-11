import pkg from 'pg'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const { Pool } = pkg

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
})

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret_in_production'

async function initDB() {
    await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      name VARCHAR(100) NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `)
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

    if (req.method === 'OPTIONS') return res.status(200).end()

    try {
        await initDB()

        // POST /api/auth?action=register
        if (req.method === 'POST' && req.query.action === 'register') {
            const { email, name, password } = req.body

            if (!email || !name || !password) {
                return res.status(400).json({ error: 'Email, name and password are required' })
            }
            if (password.length < 6) {
                return res.status(400).json({ error: 'Password must be at least 6 characters' })
            }

            // Check if email already exists
            const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()])
            if (existing.rows.length > 0) {
                return res.status(409).json({ error: 'An account with this email already exists' })
            }

            const password_hash = await bcrypt.hash(password, 12)
            const result = await pool.query(
                'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name, created_at',
                [email.toLowerCase().trim(), name.trim(), password_hash]
            )
            const user = result.rows[0]
            const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' })

            return res.status(201).json({ user, token })
        }

        // POST /api/auth?action=login
        if (req.method === 'POST' && req.query.action === 'login') {
            const { email, password } = req.body

            if (!email || !password) {
                return res.status(400).json({ error: 'Email and password are required' })
            }

            const result = await pool.query(
                'SELECT id, email, name, password_hash, created_at FROM users WHERE email = $1',
                [email.toLowerCase().trim()]
            )
            if (result.rows.length === 0) {
                return res.status(401).json({ error: 'Invalid email or password' })
            }

            const user = result.rows[0]
            const valid = await bcrypt.compare(password, user.password_hash)
            if (!valid) {
                return res.status(401).json({ error: 'Invalid email or password' })
            }

            const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' })
            const { password_hash, ...safeUser } = user

            return res.status(200).json({ user: safeUser, token })
        }

        // GET /api/auth — verify token and return current user
        if (req.method === 'GET') {
            const authHeader = req.headers.authorization
            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No token provided' })
            }

            const token = authHeader.slice(7)
            try {
                const decoded = jwt.verify(token, JWT_SECRET)
                const result = await pool.query(
                    'SELECT id, email, name, created_at FROM users WHERE id = $1',
                    [decoded.userId]
                )
                if (result.rows.length === 0) {
                    return res.status(401).json({ error: 'User not found' })
                }
                return res.status(200).json({ user: result.rows[0] })
            } catch {
                return res.status(401).json({ error: 'Invalid or expired token' })
            }
        }

        return res.status(405).json({ error: 'Method not allowed' })

    } catch (err) {
        console.error('Auth error:', err)
        return res.status(500).json({ error: 'Internal server error' })
    }
}