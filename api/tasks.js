import pkg from 'pg'
import jwt from 'jsonwebtoken'

const { Pool } = pkg

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
})

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret_in_production'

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
    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      text TEXT NOT NULL,
      completed BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW(),
      sort_order INTEGER DEFAULT 0,
      due_date DATE DEFAULT NULL,
      category_id INTEGER DEFAULT NULL,
      user_id INTEGER DEFAULT NULL
    )
  `)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0`)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date DATE DEFAULT NULL`)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category_id INTEGER DEFAULT NULL`)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS user_id INTEGER DEFAULT NULL`)
    await pool.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS category`)
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

    if (req.method === 'OPTIONS') return res.status(200).end()

    try {
        await initDB()

        const userId = getUserId(req)
        if (!userId) return res.status(401).json({ error: 'Unauthorized' })

        if (req.method === 'GET') {
            const result = await pool.query(
                'SELECT * FROM tasks WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC',
                [userId]
            )
            return res.status(200).json(result.rows)
        }

        if (req.method === 'POST') {
            const { text, due_date, category_id } = req.body
            if (!text || !text.trim()) return res.status(400).json({ error: 'Task text is required' })
            await pool.query('UPDATE tasks SET sort_order = sort_order + 1 WHERE user_id = $1', [userId])
            const result = await pool.query(
                'INSERT INTO tasks (text, sort_order, due_date, category_id, user_id) VALUES ($1, 0, $2, $3, $4) RETURNING *',
                [text.trim(), due_date || null, category_id || null, userId]
            )
            return res.status(201).json(result.rows[0])
        }

        if (req.method === 'PATCH') {
            const { id, completed } = req.body
            const result = await pool.query(
                'UPDATE tasks SET completed = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
                [completed, id, userId]
            )
            if (result.rows.length === 0) return res.status(404).json({ error: 'Task not found' })
            return res.status(200).json(result.rows[0])
        }

        if (req.method === 'PUT') {
            const { id, text, due_date, category_id, orderedIds } = req.body

            if (orderedIds && Array.isArray(orderedIds)) {
                await Promise.all(
                    orderedIds.map((taskId, index) =>
                        pool.query('UPDATE tasks SET sort_order = $1 WHERE id = $2 AND user_id = $3', [index, taskId, userId])
                    )
                )
                return res.status(200).json({ message: 'Order updated' })
            }

            if ('category_id' in req.body && !text && !('due_date' in req.body)) {
                const result = await pool.query(
                    'UPDATE tasks SET category_id = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
                    [category_id || null, id, userId]
                )
                return res.status(200).json(result.rows[0])
            }

            if ('due_date' in req.body && !text) {
                const result = await pool.query(
                    'UPDATE tasks SET due_date = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
                    [due_date || null, id, userId]
                )
                return res.status(200).json(result.rows[0])
            }

            if (text) {
                if (!text.trim()) return res.status(400).json({ error: 'Task text is required' })
                const result = await pool.query(
                    'UPDATE tasks SET text = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
                    [text.trim(), id, userId]
                )
                return res.status(200).json(result.rows[0])
            }

            return res.status(400).json({ error: 'Nothing to update' })
        }

        if (req.method === 'DELETE') {
            const { id, clearCompleted } = req.body
            if (clearCompleted) {
                await pool.query('DELETE FROM tasks WHERE completed = TRUE AND user_id = $1', [userId])
                return res.status(200).json({ message: 'Cleared completed tasks' })
            }
            if (id) {
                await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [id, userId])
                return res.status(200).json({ message: 'Task deleted' })
            }
            return res.status(400).json({ error: 'No id or clearCompleted provided' })
        }

        return res.status(405).json({ error: 'Method not allowed' })

    } catch (err) {
        console.error('DB error:', err)
        return res.status(500).json({ error: 'Internal server error' })
    }
}