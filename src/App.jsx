import { useState, useEffect, useRef } from 'react'

const API = '/api/tasks'

function fmtTime(ts) {
  const d = new Date(ts)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function Header() {
  return (
    <div className="text-center mb-8">
      <span className="inline-block text-xs font-medium tracking-widest uppercase text-gray-400 bg-white border border-gray-200 rounded-full px-3 py-1 mb-3">
        Task Manager
      </span>
      <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">
        Smart Task Manager
      </h1>
      <p className="text-sm text-gray-400 mt-1">Stay focused. Ship things.</p>
    </div>
  )
}

function TaskInput({ onAdd, loading }) {
  const [text, setText] = useState('')
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  function handleAdd() {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    onAdd(trimmed)
    setText('')
  }

  return (
    <div className="flex gap-2 p-4 border-b border-gray-100">
      <input
        ref={inputRef}
        type="text"
        placeholder="Add a new task..."
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && handleAdd()}
        className="flex-1 text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-900 placeholder-gray-300 outline-none focus:border-gray-400 transition-colors"
      />
      <button
        onClick={handleAdd}
        disabled={loading}
        className="text-sm font-medium bg-gray-900 text-white rounded-lg px-4 py-2 hover:bg-gray-700 active:scale-95 transition-all whitespace-nowrap disabled:opacity-50"
      >
        Add task
      </button>
    </div>
  )
}

function FilterBar({ filter, setFilter, counts }) {
  const filters = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'completed', label: `Done (${counts.completed})` },
  ]
  return (
    <div className="flex gap-1 px-4 py-2.5 bg-gray-50 border-b border-gray-100">
      {filters.map(f => (
        <button
          key={f.key}
          onClick={() => setFilter(f.key)}
          className={`text-xs font-medium px-3 py-1.5 rounded-full transition-all ${filter === f.key
            ? 'bg-white border border-gray-200 text-gray-900 shadow-sm'
            : 'text-gray-400 hover:text-gray-700'
            }`}
        >
          {f.label}
        </button>
      ))}
    </div>
  )
}

function TaskItem({ task, onToggle, onDelete, onEdit }) {
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(task.text)
  const editRef = useRef(null)

  useEffect(() => {
    if (editing) editRef.current?.focus()
  }, [editing])

  function handleStartEdit() {
    if (task.completed) return
    setEditText(task.text)
    setEditing(true)
  }

  function handleSave() {
    const trimmed = editText.trim()
    if (!trimmed) return handleCancel()
    if (trimmed !== task.text) onEdit(task.id, trimmed)
    setEditing(false)
  }

  function handleCancel() {
    setEditText(task.text)
    setEditing(false)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') handleSave()
    if (e.key === 'Escape') handleCancel()
  }

  return (
    <div className="group flex items-center gap-3 px-4 py-3 border-b border-gray-100 last:border-none hover:bg-gray-50 transition-colors">
      {/* Checkbox */}
      <button
        onClick={() => onToggle(task.id, !task.completed)}
        className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${task.completed
          ? 'bg-gray-900 border-gray-900'
          : 'border-gray-300 hover:border-gray-500'
          }`}
      >
        {task.completed && (
          <svg width="9" height="9" viewBox="0 0 9 9" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="1.5,4.5 3.5,6.5 7.5,2.5" />
          </svg>
        )}
      </button>

      {/* Task text or edit input */}
      {editing ? (
        <input
          ref={editRef}
          value={editText}
          onChange={e => setEditText(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          className="flex-1 text-sm bg-white border border-gray-300 rounded-md px-2 py-0.5 text-gray-900 outline-none focus:border-gray-500 transition-colors"
        />
      ) : (
        <span
          onDoubleClick={handleStartEdit}
          title={task.completed ? '' : 'Double-click to edit'}
          className={`flex-1 text-sm leading-snug transition-all select-none ${task.completed
            ? 'line-through text-gray-300 cursor-default'
            : 'text-gray-800 cursor-text'
            }`}
        >
          {task.text}
        </span>
      )}

      {/* Action buttons — hidden while editing */}
      {!editing && (
        <>
          <span className="text-[11px] text-gray-300 font-mono flex-shrink-0">
            {fmtTime(task.created_at)}
          </span>

          {/* Edit button */}
          {!task.completed && (
            <button
              onClick={handleStartEdit}
              className="w-6 h-6 rounded flex items-center justify-center text-gray-300 opacity-0 group-hover:opacity-100 hover:bg-blue-50 hover:text-blue-400 transition-all"
              title="Edit task"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8.5 1.5l2 2-6 6H2.5v-2l6-6z" />
              </svg>
            </button>
          )}

          {/* Delete button */}
          <button
            onClick={() => onDelete(task.id)}
            className="w-6 h-6 rounded flex items-center justify-center text-gray-300 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-400 transition-all"
            title="Delete task"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <line x1="2" y1="2" x2="10" y2="10" />
              <line x1="10" y1="2" x2="2" y2="10" />
            </svg>
          </button>
        </>
      )}

      {/* Save / Cancel buttons while editing */}
      {editing && (
        <div className="flex gap-1 flex-shrink-0">
          <button
            onMouseDown={e => { e.preventDefault(); handleSave() }}
            className="text-[11px] font-medium px-2 py-0.5 rounded bg-gray-900 text-white hover:bg-gray-700 transition-colors"
          >
            Save
          </button>
          <button
            onMouseDown={e => { e.preventDefault(); handleCancel() }}
            className="text-[11px] font-medium px-2 py-0.5 rounded border border-gray-200 text-gray-400 hover:text-gray-600 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  )
}

function TaskList({ tasks, onToggle, onDelete, onEdit, loading }) {
  if (loading) {
    return <div className="text-center py-16 text-gray-300 text-sm">Loading tasks...</div>
  }
  if (tasks.length === 0) {
    return <div className="text-center py-16 text-gray-300 text-sm">No tasks yet. Add one above 👆</div>
  }
  return (
    <div>
      {tasks.map(t => (
        <TaskItem key={t.id} task={t} onToggle={onToggle} onDelete={onDelete} onEdit={onEdit} />
      ))}
    </div>
  )
}

function Footer({ tasks, onClearCompleted }) {
  const active = tasks.filter(t => !t.completed).length
  const completed = tasks.filter(t => t.completed).length
  return (
    <div className="flex justify-between items-center px-4 py-3 bg-gray-50 border-t border-gray-100">
      <span className="text-xs text-gray-400">
        {active === 0 && tasks.length > 0 ? 'All done! 🎉' : `${active} task${active !== 1 ? 's' : ''} remaining`}
      </span>
      <button
        onClick={onClearCompleted}
        disabled={completed === 0}
        className="text-xs font-medium text-gray-400 px-2.5 py-1 rounded transition-all hover:text-red-400 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-gray-400 disabled:hover:bg-transparent"
      >
        Clear completed
      </button>
    </div>
  )
}

export default function App() {
  const [tasks, setTasks] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => { fetchTasks() }, [])

  async function fetchTasks() {
    try {
      setLoading(true)
      const res = await fetch(API)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setTasks(data)
      setError(null)
    } catch (err) {
      setError('Could not load tasks. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  async function addTask(text) {
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      })
      if (!res.ok) throw new Error('Failed to add')
      const newTask = await res.json()
      setTasks(prev => [newTask, ...prev])
    } catch { setError('Could not add task.') }
  }

  async function toggleTask(id, completed) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed } : t))
    try {
      const res = await fetch(API, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, completed })
      })
      if (!res.ok) throw new Error('Failed to update')
    } catch {
      setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !completed } : t))
    }
  }

  async function deleteTask(id) {
    setTasks(prev => prev.filter(t => t.id !== id))
    try {
      const res = await fetch(API, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      if (!res.ok) throw new Error('Failed to delete')
    } catch { fetchTasks() }
  }

  async function editTask(id, text) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, text } : t))
    try {
      const res = await fetch(API, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, text })
      })
      if (!res.ok) throw new Error('Failed to edit')
    } catch { fetchTasks() }
  }

  async function clearCompleted() {
    setTasks(prev => prev.filter(t => !t.completed))
    try {
      const res = await fetch(API, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearCompleted: true })
      })
      if (!res.ok) throw new Error('Failed to clear')
    } catch { fetchTasks() }
  }

  const filtered = tasks.filter(t => {
    if (filter === 'active') return !t.completed
    if (filter === 'completed') return t.completed
    return true
  })

  const counts = {
    all: tasks.length,
    active: tasks.filter(t => !t.completed).length,
    completed: tasks.filter(t => t.completed).length,
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-lg mx-auto">
        <Header />
        {error && (
          <div className="mb-4 text-xs text-red-400 bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-center">
            {error}
          </div>
        )}
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
          <TaskInput onAdd={addTask} loading={loading} />
          <FilterBar filter={filter} setFilter={setFilter} counts={counts} />
          <TaskList tasks={filtered} onToggle={toggleTask} onDelete={deleteTask} onEdit={editTask} loading={loading} />
          <Footer tasks={tasks} onClearCompleted={clearCompleted} />
        </div>
      </div>
    </div>
  )
}