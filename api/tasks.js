import pkg from 'pg'
const { Pool } = pkg

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
})

async function initDB() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS tasks (
            id SERIAL PRIMARY KEY,
            text TEXT NOT NULL,
            completed BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT NOW(),
            sort_order INTEGER DEFAULT 0,
            due_date DATE DEFAULT NULL,
            category_id INTEGER DEFAULT NULL
        )
    `)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0`)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date DATE DEFAULT NULL`)
    await pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category_id INTEGER DEFAULT NULL`)
    // Drop old string column if migrating from previous schema
    await pool.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS category`)
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

    if (req.method === 'OPTIONS') return res.status(200).end()

    try {
        await initDB()

        // GET — fetch all tasks
        if (req.method === 'GET') {
            const result = await pool.query(
                'SELECT * FROM tasks ORDER BY sort_order ASC, created_at DESC'
            )
            return res.status(200).json(result.rows)
        }

        // POST — create a new task
        if (req.method === 'POST') {
            const { text, due_date, category_id } = req.body
            if (!text || !text.trim()) {
                return res.status(400).json({ error: 'Task text is required' })
            }
            await pool.query('UPDATE tasks SET sort_order = sort_order + 1')
            const result = await pool.query(
                'INSERT INTO tasks (text, sort_order, due_date, category_id) VALUES ($1, 0, $2, $3) RETURNING *',
                [text.trim(), due_date || null, category_id || null]
            )
            return res.status(201).json(result.rows[0])
        }

        // PATCH — toggle completed
        if (req.method === 'PATCH') {
            const { id, completed } = req.body
            const result = await pool.query(
                'UPDATE tasks SET completed = $1 WHERE id = $2 RETURNING *',
                [completed, id]
            )
            return res.status(200).json(result.rows[0])
        }

        // PUT — edit text, set due date, set category_id, or reorder
        if (req.method === 'PUT') {
            const { id, text, due_date, category_id, orderedIds } = req.body

            // Bulk reorder
            if (orderedIds && Array.isArray(orderedIds)) {
                await Promise.all(
                    orderedIds.map((taskId, index) =>
                        pool.query('UPDATE tasks SET sort_order = $1 WHERE id = $2', [index, taskId])
                    )
                )
                return res.status(200).json({ message: 'Order updated' })
            }

            // Set / clear category
            if ('category_id' in req.body && !text && !('due_date' in req.body)) {
                const result = await pool.query(
                    'UPDATE tasks SET category_id = $1 WHERE id = $2 RETURNING *',
                    [category_id || null, id]
                )
                return res.status(200).json(result.rows[0])
            }

            // Set / clear due date
            if ('due_date' in req.body && !text) {
                const result = await pool.query(
                    'UPDATE tasks SET due_date = $1 WHERE id = $2 RETURNING *',
                    [due_date || null, id]
                )
                return res.status(200).json(result.rows[0])
            }

            // Edit text
            if (text) {
                if (!text.trim()) return res.status(400).json({ error: 'Task text is required' })
                const result = await pool.query(
                    'UPDATE tasks SET text = $1 WHERE id = $2 RETURNING *',
                    [text.trim(), id]
                )
                return res.status(200).json(result.rows[0])
            }

            return res.status(400).json({ error: 'Nothing to update' })
        }

        // DELETE — delete one task or all completed
        if (req.method === 'DELETE') {
            const { id, clearCompleted } = req.body
            if (clearCompleted) {
                await pool.query('DELETE FROM tasks WHERE completed = TRUE')
                return res.status(200).json({ message: 'Cleared completed tasks' })
            }
            if (id) {
                await pool.query('DELETE FROM tasks WHERE id = $1', [id])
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