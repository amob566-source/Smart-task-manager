import { useState, useEffect, useRef } from 'react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

const API = '/api/tasks'

function fmtTime(ts) {
  const d = new Date(ts)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

// ── Dark Mode Hook ──────────────────────────────────────────────
function useDarkMode() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('stm_dark_mode')
    if (saved !== null) return saved === 'true'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  useEffect(() => {
    localStorage.setItem('stm_dark_mode', dark)
    if (dark) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }, [dark])

  return [dark, setDark]
}

// ── Icons ───────────────────────────────────────────────────────
function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

function DragHandleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <line x1="3" y1="4" x2="11" y2="4" />
      <line x1="3" y1="7" x2="11" y2="7" />
      <line x1="3" y1="10" x2="11" y2="10" />
    </svg>
  )
}

// ── Header ──────────────────────────────────────────────────────
function Header({ dark, onToggleDark }) {
  return (
    <div className="relative text-center mb-8">
      <button
        onClick={onToggleDark}
        className="absolute right-0 top-0 w-9 h-9 rounded-full flex items-center justify-center border transition-all
          dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200
          border-gray-200 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {dark ? <SunIcon /> : <MoonIcon />}
      </button>
      <span className="inline-block text-xs font-medium tracking-widest uppercase mb-3
        dark:text-gray-500 dark:bg-gray-800 dark:border-gray-700
        text-gray-400 bg-white border border-gray-200 rounded-full px-3 py-1">
        Task Manager
      </span>
      <h1 className="text-2xl font-semibold tracking-tight dark:text-white text-gray-900">
        Smart Task Manager
      </h1>
      <p className="text-sm mt-1 dark:text-gray-500 text-gray-400">Stay focused. Ship things.</p>
    </div>
  )
}

// ── Task Input ──────────────────────────────────────────────────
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
    <div className="flex gap-2 p-4 border-b dark:border-gray-700 border-gray-100">
      <input
        ref={inputRef}
        type="text"
        placeholder="Add a new task..."
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && handleAdd()}
        className="flex-1 text-sm rounded-lg px-3 py-2 outline-none transition-colors
          dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400
          bg-gray-50 border border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400"
      />
      <button
        onClick={handleAdd}
        disabled={loading}
        className="text-sm font-medium rounded-lg px-4 py-2 transition-all whitespace-nowrap active:scale-95 disabled:opacity-50
          dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200
          bg-gray-900 text-white hover:bg-gray-700"
      >
        Add task
      </button>
    </div>
  )
}

// ── Filter Bar ──────────────────────────────────────────────────
function FilterBar({ filter, setFilter, counts }) {
  const filters = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'completed', label: `Done (${counts.completed})` },
  ]
  return (
    <div className="flex gap-1 px-4 py-2.5 border-b dark:border-gray-700 dark:bg-gray-800 border-gray-100 bg-gray-50">
      {filters.map(f => (
        <button
          key={f.key}
          onClick={() => setFilter(f.key)}
          className={`text-xs font-medium px-3 py-1.5 rounded-full transition-all ${filter === f.key
              ? 'dark:bg-gray-700 dark:border-gray-600 dark:text-white bg-white border border-gray-200 text-gray-900 shadow-sm'
              : 'dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-700'
            }`}
        >
          {f.label}
        </button>
      ))}
    </div>
  )
}

// ── Sortable Task Item ──────────────────────────────────────────
function TaskItem({ task, onToggle, onDelete, onEdit }) {
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(task.text)
  const editRef = useRef(null)

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : 'auto',
  }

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

  const isDark = document.documentElement.classList.contains('dark')

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-2 px-3 py-3 border-b last:border-none transition-colors
        dark:border-gray-700 dark:hover:bg-gray-700/50
        border-gray-100 hover:bg-gray-50
        ${isDragging ? 'dark:bg-gray-700 bg-white shadow-lg rounded-xl' : ''}`}
    >
      {/* Drag handle — always visible on mobile, hover-only on desktop */}
      <button
        {...attributes}
        {...listeners}
        className="flex-shrink-0 cursor-grab active:cursor-grabbing p-1 rounded transition-opacity touch-none
          opacity-100 sm:opacity-0 sm:group-hover:opacity-100
          dark:text-gray-600 dark:hover:text-gray-400
          text-gray-300 hover:text-gray-500"
        title="Drag to reorder"
        tabIndex={-1}
      >
        <DragHandleIcon />
      </button>

      {/* Checkbox */}
      <button
        onClick={() => onToggle(task.id, !task.completed)}
        className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${task.completed
            ? 'bg-gray-900 border-gray-900 dark:bg-white dark:border-white'
            : 'border-gray-300 hover:border-gray-500 dark:border-gray-600 dark:hover:border-gray-400'
          }`}
      >
        {task.completed && (
          <svg width="9" height="9" viewBox="0 0 9 9" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            stroke={isDark ? '#111' : 'white'}>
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
          className="flex-1 text-sm rounded-md px-2 py-0.5 outline-none transition-colors
            dark:bg-gray-600 dark:border-gray-500 dark:text-white
            bg-white border border-gray-300 text-gray-900 focus:border-gray-500"
        />
      ) : (
        <span
          onDoubleClick={handleStartEdit}
          title={task.completed ? '' : 'Double-click to edit'}
          className={`flex-1 text-sm leading-snug transition-all select-none ${task.completed
              ? 'line-through dark:text-gray-600 text-gray-300 cursor-default'
              : 'dark:text-gray-200 text-gray-800 cursor-text'
            }`}
        >
          {task.text}
        </span>
      )}

      {/* Right-side fixed slot: timestamp + edit + delete — always same width */}
      {!editing && (
        <div className="flex items-center gap-1 flex-shrink-0 ml-auto">
          {/* Timestamp — always present, fixed width */}
          <span className="text-[11px] font-mono w-[44px] text-right dark:text-gray-600 text-gray-300">
            {fmtTime(task.created_at)}
          </span>

          {/* Edit button — visible slot always, but invisible when completed */}
          <button
            onClick={handleStartEdit}
            disabled={task.completed}
            className={`w-6 h-6 rounded flex items-center justify-center transition-all
              ${task.completed
                ? 'invisible'
                : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:bg-blue-900/40 dark:hover:text-blue-400 text-gray-300 hover:bg-blue-50 hover:text-blue-400'
              }`}
            title="Edit task"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8.5 1.5l2 2-6 6H2.5v-2l6-6z" />
            </svg>
          </button>

          {/* Delete button — always present */}
          <button
            onClick={() => onDelete(task.id)}
            className="w-6 h-6 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all
              dark:text-gray-600 dark:hover:bg-red-900/40 dark:hover:text-red-400
              text-gray-300 hover:bg-red-50 hover:text-red-400"
            title="Delete task"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <line x1="2" y1="2" x2="10" y2="10" />
              <line x1="10" y1="2" x2="2" y2="10" />
            </svg>
          </button>
        </div>
      )}

      {/* Save / Cancel while editing */}
      {editing && (
        <div className="flex gap-1 flex-shrink-0 ml-auto">
          <button
            onMouseDown={e => { e.preventDefault(); handleSave() }}
            className="text-[11px] font-medium px-2 py-0.5 rounded transition-colors
              dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200
              bg-gray-900 text-white hover:bg-gray-700"
          >
            Save
          </button>
          <button
            onMouseDown={e => { e.preventDefault(); handleCancel() }}
            className="text-[11px] font-medium px-2 py-0.5 rounded transition-colors
              dark:border-gray-600 dark:text-gray-400 dark:hover:text-gray-200
              border border-gray-200 text-gray-400 hover:text-gray-600"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  )
}

// ── Task List with DnD ──────────────────────────────────────────
function TaskList({ tasks, onToggle, onDelete, onEdit, onReorder, loading }) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,       // hold for 200ms before drag starts
        tolerance: 8,     // allow 8px movement before cancelling
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  if (loading) {
    return (
      <div className="text-center py-16 text-sm dark:text-gray-600 text-gray-300">
        Loading tasks...
      </div>
    )
  }
  if (tasks.length === 0) {
    return (
      <div className="text-center py-16 text-sm dark:text-gray-600 text-gray-300">
        No tasks yet. Add one above 👆
      </div>
    )
  }

  function handleDragEnd(event) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = tasks.findIndex(t => t.id === active.id)
    const newIndex = tasks.findIndex(t => t.id === over.id)
    const reordered = arrayMove(tasks, oldIndex, newIndex)
    onReorder(reordered)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div>
          {tasks.map(t => (
            <TaskItem
              key={t.id}
              task={t}
              onToggle={onToggle}
              onDelete={onDelete}
              onEdit={onEdit}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

// ── Footer ──────────────────────────────────────────────────────
function Footer({ tasks, onClearCompleted }) {
  const active = tasks.filter(t => !t.completed).length
  const completed = tasks.filter(t => t.completed).length
  return (
    <div className="flex justify-between items-center px-4 py-3 border-t
      dark:border-gray-700 dark:bg-gray-800
      border-gray-100 bg-gray-50">
      <span className="text-xs dark:text-gray-500 text-gray-400">
        {active === 0 && tasks.length > 0
          ? 'All done! 🎉'
          : `${active} task${active !== 1 ? 's' : ''} remaining`}
      </span>
      <button
        onClick={onClearCompleted}
        disabled={completed === 0}
        className="text-xs font-medium px-2.5 py-1 rounded transition-all
          dark:text-gray-500 dark:hover:text-red-400 dark:hover:bg-red-900/30
          text-gray-400 hover:text-red-400 hover:bg-red-50
          disabled:opacity-30 disabled:cursor-not-allowed
          disabled:hover:text-gray-400 disabled:hover:bg-transparent
          dark:disabled:hover:text-gray-500 dark:disabled:hover:bg-transparent"
      >
        Clear completed
      </button>
    </div>
  )
}

// ── App ─────────────────────────────────────────────────────────
export default function App() {
  const [tasks, setTasks] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [dark, setDark] = useDarkMode()

  useEffect(() => { fetchTasks() }, [])

  async function fetchTasks() {
    try {
      setLoading(true)
      const res = await fetch(API)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setTasks(data)
      setError(null)
    } catch {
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

  async function reorderTasks(reordered) {
    setTasks(reordered)
    try {
      const res = await fetch(API, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: reordered.map(t => t.id) })
      })
      if (!res.ok) throw new Error('Failed to reorder')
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
    <div className="min-h-screen px-4 py-12 transition-colors dark:bg-gray-900 bg-gray-50">
      <div className="max-w-lg mx-auto">
        <Header dark={dark} onToggleDark={() => setDark(d => !d)} />

        {error && (
          <div className="mb-4 text-xs text-red-400 bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-center dark:bg-red-900/20 dark:border-red-900/40">
            {error}
          </div>
        )}

        <div className="border rounded-2xl overflow-hidden shadow-sm transition-colors
          dark:bg-gray-800 dark:border-gray-700
          bg-white border-gray-200">
          <TaskInput onAdd={addTask} loading={loading} />
          <FilterBar filter={filter} setFilter={setFilter} counts={counts} />
          <TaskList
            tasks={filtered}
            onToggle={toggleTask}
            onDelete={deleteTask}
            onEdit={editTask}
            onReorder={reorderTasks}
            loading={loading}
          />
          <Footer tasks={tasks} onClearCompleted={clearCompleted} />
        </div>

        <p className="text-center text-xs mt-4 dark:text-gray-700 text-gray-300">
          Hold & drag to reorder · Double-click to edit
        </p>
      </div>
    </div>
  )
}