import pkg from 'pg'
const { Pool } = pkg

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
})

// Color options users can pick from
export const VALID_COLORS = [
    'violet', 'sky', 'emerald', 'orange', 'rose', 'amber', 'teal', 'indigo'
]

async function initDB() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS categories (
            id SERIAL PRIMARY KEY,
            name VARCHAR(50) NOT NULL,
            color VARCHAR(30) NOT NULL DEFAULT 'violet',
            created_at TIMESTAMP DEFAULT NOW()
        )
    `)
    // Migrate tasks table: swap VARCHAR category for INTEGER category_id FK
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

    if (req.method === 'OPTIONS') return res.status(200).end()

    try {
        await initDB()

        // GET — fetch all categories
        if (req.method === 'GET') {
            const result = await pool.query(
                'SELECT * FROM categories ORDER BY created_at ASC'
            )
            return res.status(200).json(result.rows)
        }

        // POST — create a new category
        if (req.method === 'POST') {
            const { name, color } = req.body
            if (!name || !name.trim()) {
                return res.status(400).json({ error: 'Category name is required' })
            }
            const safeColor = VALID_COLORS.includes(color) ? color : 'violet'
            const result = await pool.query(
                'INSERT INTO categories (name, color) VALUES ($1, $2) RETURNING *',
                [name.trim(), safeColor]
            )
            return res.status(201).json(result.rows[0])
        }

        // DELETE — delete a category (tasks with this category get category_id = NULL via FK ON DELETE SET NULL)
        if (req.method === 'DELETE') {
            const { id } = req.body
            if (!id) return res.status(400).json({ error: 'No id provided' })
            await pool.query('DELETE FROM categories WHERE id = $1', [id])
            return res.status(200).json({ message: 'Category deleted' })
        }

        return res.status(405).json({ error: 'Method not allowed' })

    } catch (err) {
        console.error('DB error:', err)
        return res.status(500).json({ error: 'Internal server error' })
    }
}