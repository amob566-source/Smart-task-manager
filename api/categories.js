import pkg from 'pg'
import jwt from 'jsonwebtoken'

const { Pool } = pkg

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
})

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret_in_production'

export const VALID_COLORS = [
    'violet', 'sky', 'emerald', 'orange', 'rose', 'amber', 'teal', 'indigo'
]

function getUserId(req) {
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null
    try {
        const decoded = jwt.verify(authHeader.slice(7), JWT_SECRET)
        return decoded.userId
    } catch { return null }
}

async function initDB() {
    await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(50) NOT NULL,
      color VARCHAR(30) NOT NULL DEFAULT 'violet',
      created_at TIMESTAMP DEFAULT NOW(),
      user_id INTEGER DEFAULT NULL
    )
  `)
    await pool.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS user_id INTEGER DEFAULT NULL`)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category_id INTEGER DEFAULT NULL`)
    await pool.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS category`)
    await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'tasks_category_id_fkey'
      ) THEN
        ALTER TABLE tasks
          ADD CONSTRAINT tasks_category_id_fkey
          FOREIGN KEY (category_id)
          REFERENCES categories(id)
          ON DELETE SET NULL;
      END IF;
    END $$;
  `)
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

    if (req.method === 'OPTIONS') return res.status(200).end()

    try {
        await initDB()

        const userId = getUserId(req)
        if (!userId) return res.status(401).json({ error: 'Unauthorized' })

        if (req.method === 'GET') {
            const result = await pool.query(
                'SELECT * FROM categories WHERE user_id = $1 ORDER BY created_at ASC',
                [userId]
            )
            return res.status(200).json(result.rows)
        }

        if (req.method === 'POST') {
            const { name, color } = req.body
            if (!name || !name.trim()) return res.status(400).json({ error: 'Category name is required' })
            const safeColor = VALID_COLORS.includes(color) ? color : 'violet'
            const result = await pool.query(
                'INSERT INTO categories (name, color, user_id) VALUES ($1, $2, $3) RETURNING *',
                [name.trim(), safeColor, userId]
            )
            return res.status(201).json(result.rows[0])
        }

        if (req.method === 'DELETE') {
            const { id } = req.body
            if (!id) return res.status(400).json({ error: 'No id provided' })
            await pool.query('DELETE FROM categories WHERE id = $1 AND user_id = $2', [id, userId])
            return res.status(200).json({ message: 'Category deleted' })
        }

        return res.status(405).json({ error: 'Method not allowed' })

    } catch (err) {
        console.error('DB error:', err)
        return res.status(500).json({ error: 'Internal server error' })
    }
}