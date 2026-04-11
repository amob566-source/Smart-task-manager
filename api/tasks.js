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
      sort_order INTEGER DEFAULT 0
    )
  `)
    // Add sort_order column if it doesn't exist (for existing databases)
    await pool.query(`
    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sort_order INTEGER DEFAULT 0
  `)
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

    if (req.method === 'OPTIONS') return res.status(200).end()

    try {
        await initDB()

        // GET — fetch all tasks ordered by sort_order
        if (req.method === 'GET') {
            const result = await pool.query(
                'SELECT * FROM tasks ORDER BY sort_order ASC, created_at DESC'
            )
            return res.status(200).json(result.rows)
        }

        // POST — create a new task (put it at the top, sort_order = 0, shift others)
        if (req.method === 'POST') {
            const { text } = req.body
            if (!text || !text.trim()) {
                return res.status(400).json({ error: 'Task text is required' })
            }
            await pool.query('UPDATE tasks SET sort_order = sort_order + 1')
            const result = await pool.query(
                'INSERT INTO tasks (text, sort_order) VALUES ($1, 0) RETURNING *',
                [text.trim()]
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

        // PUT — edit task text OR update sort order for all tasks
        if (req.method === 'PUT') {
            const { id, text, orderedIds } = req.body

            // Reorder: bulk update sort_order
            if (orderedIds && Array.isArray(orderedIds)) {
                await Promise.all(
                    orderedIds.map((taskId, index) =>
                        pool.query('UPDATE tasks SET sort_order = $1 WHERE id = $2', [index, taskId])
                    )
                )
                return res.status(200).json({ message: 'Order updated' })
            }

            // Edit text
            if (!text || !text.trim()) {
                return res.status(400).json({ error: 'Task text is required' })
            }
            const result = await pool.query(
                'UPDATE tasks SET text = $1 WHERE id = $2 RETURNING *',
                [text.trim(), id]
            )
            return res.status(200).json(result.rows[0])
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