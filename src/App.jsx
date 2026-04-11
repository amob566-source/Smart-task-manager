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
const CAT_API = '/api/categories'

// ── Color palette users pick from when creating a category ──────
export const COLOR_OPTIONS = [
  { key: 'violet', light: 'bg-violet-50 text-violet-600 border-violet-200', dark: 'dark:bg-violet-900/20 dark:text-violet-400 dark:border-violet-800/40', dot: 'bg-violet-400' },
  { key: 'sky', light: 'bg-sky-50 text-sky-600 border-sky-200', dark: 'dark:bg-sky-900/20 dark:text-sky-400 dark:border-sky-800/40', dot: 'bg-sky-400' },
  { key: 'emerald', light: 'bg-emerald-50 text-emerald-600 border-emerald-200', dark: 'dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800/40', dot: 'bg-emerald-400' },
  { key: 'orange', light: 'bg-orange-50 text-orange-500 border-orange-200', dark: 'dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800/40', dot: 'bg-orange-400' },
  { key: 'rose', light: 'bg-rose-50 text-rose-500 border-rose-200', dark: 'dark:bg-rose-900/20 dark:text-rose-400 dark:border-rose-800/40', dot: 'bg-rose-400' },
  { key: 'amber', light: 'bg-amber-50 text-amber-500 border-amber-200', dark: 'dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800/40', dot: 'bg-amber-400' },
  { key: 'teal', light: 'bg-teal-50 text-teal-600 border-teal-200', dark: 'dark:bg-teal-900/20 dark:text-teal-400 dark:border-teal-800/40', dot: 'bg-teal-400' },
  { key: 'indigo', light: 'bg-indigo-50 text-indigo-600 border-indigo-200', dark: 'dark:bg-indigo-900/20 dark:text-indigo-400 dark:border-indigo-800/40', dot: 'bg-indigo-400' },
]

function getColor(colorKey) {
  return COLOR_OPTIONS.find(c => c.key === colorKey) || COLOR_OPTIONS[0]
}

// ── Helpers ─────────────────────────────────────────────────────
function fmtTime(ts) {
  const d = new Date(ts)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function fmtDueDate(dateStr) {
  if (!dateStr) return null
  const datePart = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null
  const due = new Date(datePart + 'T00:00:00')
  if (isNaN(due.getTime())) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate())
  const diffDays = Math.round((dueDay - today) / (1000 * 60 * 60 * 24))
  if (diffDays < 0) return { label: `Overdue by ${Math.abs(diffDays)}d`, color: 'overdue' }
  if (diffDays === 0) return { label: 'Due today', color: 'today' }
  if (diffDays === 1) return { label: 'Due tomorrow', color: 'soon' }
  if (diffDays <= 7) return { label: `Due in ${diffDays}d`, color: 'soon' }
  return { label: due.toLocaleDateString([], { month: 'short', day: 'numeric' }), color: 'normal' }
}

function todayStr() {
  return new Date().toISOString().split('T')[0]
}

// ── Dark Mode ────────────────────────────────────────────────────
function useDarkMode() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('stm_dark_mode')
    if (saved !== null) return saved === 'true'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    localStorage.setItem('stm_dark_mode', dark)
    if (dark) document.documentElement.classList.add('dark')
    else document.documentElement.classList.remove('dark')
  }, [dark])
  return [dark, setDark]
}

// ── Icons ────────────────────────────────────────────────────────
function SunIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg> }
function MoonIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg> }
function DragHandleIcon() { return <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><line x1="3" y1="4" x2="11" y2="4" /><line x1="3" y1="7" x2="11" y2="7" /><line x1="3" y1="10" x2="11" y2="10" /></svg> }
function CalendarIcon() { return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg> }
function XSmallIcon() { return <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="1" y1="1" x2="9" y2="9" /><line x1="9" y1="1" x2="1" y2="9" /></svg> }
function TagIcon() { return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg> }
function SettingsIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg> }

// ── Due Date Badge ───────────────────────────────────────────────
function DueDateBadge({ dateStr, completed, onClear }) {
  const info = fmtDueDate(dateStr)
  if (!info) return null
  const colorMap = {
    overdue: 'bg-red-50 text-red-500 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/40',
    today: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800/40',
    soon: 'bg-blue-50 text-blue-500 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800/40',
    normal: 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700 dark:text-gray-400 dark:border-gray-600',
  }
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap ${completed ? 'opacity-40' : ''} ${colorMap[info.color]}`}>
      <CalendarIcon />
      {info.label}
      {!completed && onClear && (
        <button onClick={e => { e.stopPropagation(); onClear() }} className="ml-0.5 hover:opacity-70 transition-opacity" title="Remove due date">
          <XSmallIcon />
        </button>
      )}
    </span>
  )
}

// ── Category Badge ───────────────────────────────────────────────
function CategoryBadge({ category, completed, onClear }) {
  if (!category) return null
  const col = getColor(category.color)
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap ${completed ? 'opacity-40' : ''} ${col.light} ${col.dark}`}>
      {category.name}
      {!completed && onClear && (
        <button onClick={e => { e.stopPropagation(); onClear() }} className="ml-0.5 hover:opacity-70 transition-opacity" title="Remove category">
          <XSmallIcon />
        </button>
      )}
    </span>
  )
}

// ── Category Picker (inline pill list) ──────────────────────────
function CategoryPicker({ value, categories, onChange }) {
  if (categories.length === 0) {
    return <span className="text-[11px] text-gray-400 dark:text-gray-500 italic">No categories yet — create one in settings.</span>
  }
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {categories.map(cat => {
        const col = getColor(cat.color)
        const active = value === cat.id
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onChange(active ? null : cat.id)}
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border transition-all ${active ? `${col.light} ${col.dark}` : 'border-gray-200 text-gray-400 hover:text-gray-600 dark:border-gray-600 dark:text-gray-500 dark:hover:text-gray-300'}`}
          >
            {cat.name}
          </button>
        )
      })}
    </div>
  )
}

// ── Manage Categories Modal ──────────────────────────────────────
function ManageCategoriesModal({ categories, onAdd, onDelete, onClose }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('violet')
  const [err, setErr] = useState('')
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  function handleAdd() {
    const trimmed = name.trim()
    if (!trimmed) { setErr('Name is required.'); return }
    if (categories.some(c => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setErr('A category with that name already exists.')
      return
    }
    onAdd(trimmed, color)
    setName('')
    setColor('violet')
    setErr('')
  }

  return (
    // Backdrop
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="w-full max-w-sm rounded-2xl shadow-xl border transition-colors
        dark:bg-gray-800 dark:border-gray-700 bg-white border-gray-200">

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b dark:border-gray-700 border-gray-100">
          <div className="flex items-center gap-2">
            <TagIcon />
            <h2 className="text-sm font-semibold dark:text-white text-gray-900">Manage Categories</h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center transition-colors
              dark:text-gray-400 dark:hover:bg-gray-700 text-gray-400 hover:bg-gray-100"
          >
            <XSmallIcon />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Create new */}
          <div className="space-y-3">
            <p className="text-xs font-medium dark:text-gray-400 text-gray-500 uppercase tracking-wide">New category</p>

            {/* Name input */}
            <input
              ref={inputRef}
              type="text"
              placeholder="Category name..."
              value={name}
              maxLength={50}
              onChange={e => { setName(e.target.value); setErr('') }}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              className="w-full text-sm rounded-lg px-3 py-2 outline-none border transition-colors
                dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400
                bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400"
            />

            {/* Color swatches */}
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_OPTIONS.map(c => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setColor(c.key)}
                  title={c.key}
                  className={`w-6 h-6 rounded-full transition-all ${c.dot} ${color === c.key ? 'ring-2 ring-offset-2 ring-gray-400 dark:ring-offset-gray-800 scale-110' : 'opacity-60 hover:opacity-100'}`}
                />
              ))}
            </div>

            {/* Preview + error */}
            <div className="flex items-center gap-3">
              {name.trim() && (
                <span className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded border ${getColor(color).light} ${getColor(color).dark}`}>
                  {name.trim()}
                </span>
              )}
              {err && <p className="text-[11px] text-red-400">{err}</p>}
            </div>

            <button
              onClick={handleAdd}
              className="w-full text-sm font-medium rounded-lg py-2 transition-all active:scale-95
                dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200
                bg-gray-900 text-white hover:bg-gray-700"
            >
              Add category
            </button>
          </div>

          {/* Existing list */}
          {categories.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium dark:text-gray-400 text-gray-500 uppercase tracking-wide">Existing</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {categories.map(cat => {
                  const col = getColor(cat.color)
                  return (
                    <div key={cat.id} className="flex items-center justify-between px-3 py-2 rounded-lg
                      dark:bg-gray-700/50 bg-gray-50">
                      <span className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded border ${col.light} ${col.dark}`}>
                        {cat.name}
                      </span>
                      <button
                        onClick={() => onDelete(cat.id)}
                        className="text-[11px] font-medium px-2 py-0.5 rounded transition-colors
                          dark:text-gray-500 dark:hover:text-red-400 dark:hover:bg-red-900/30
                          text-gray-400 hover:text-red-400 hover:bg-red-50"
                        title="Delete category"
                      >
                        Delete
                      </button>
                    </div>
                  )
                })}
              </div>
              <p className="text-[11px] dark:text-gray-600 text-gray-300">Deleting a category removes it from all tasks.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Header ───────────────────────────────────────────────────────
function Header({ dark, onToggleDark, onOpenCategories }) {
  return (
    <div className="relative text-center mb-8">
      {/* Left: manage categories */}
      <button
        onClick={onOpenCategories}
        className="absolute left-0 top-0 w-9 h-9 rounded-full flex items-center justify-center border transition-all
          dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200
          border-gray-200 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        title="Manage categories"
      >
        <SettingsIcon />
      </button>

      {/* Right: dark mode */}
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
      <h1 className="text-2xl font-semibold tracking-tight dark:text-white text-gray-900">Smart Task Manager</h1>
      <p className="text-sm mt-1 dark:text-gray-500 text-gray-400">Stay focused. Ship things.</p>
    </div>
  )
}

// ── Task Input ───────────────────────────────────────────────────
function TaskInput({ onAdd, loading, categories }) {
  const [text, setText] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [showDate, setShowDate] = useState(false)
  const [categoryId, setCategoryId] = useState(null)
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  function handleAdd() {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    onAdd(trimmed, dueDate || null, categoryId || null)
    setText('')
    setDueDate('')
    setShowDate(false)
    setCategoryId(null)
  }

  return (
    <div className="border-b dark:border-gray-700 border-gray-100">
      <div className="flex gap-2 p-4 pb-3">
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

      {/* Category + due date row */}
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <CategoryPicker value={categoryId} categories={categories} onChange={setCategoryId} />

        <span className="text-gray-200 dark:text-gray-700 select-none">|</span>

        <button
          onClick={() => setShowDate(s => !s)}
          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-all
            ${showDate
              ? 'dark:bg-blue-900/30 dark:border-blue-700 dark:text-blue-400 bg-blue-50 border-blue-200 text-blue-500'
              : 'dark:border-gray-600 dark:text-gray-500 dark:hover:text-gray-300 border-gray-200 text-gray-400 hover:text-gray-600'
            }`}
        >
          <CalendarIcon />
          {showDate ? 'Hide date' : 'Add due date'}
        </button>

        {showDate && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dueDate}
              min={todayStr()}
              onChange={e => setDueDate(e.target.value)}
              className="text-xs rounded-lg px-2 py-1 outline-none border transition-colors
                dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200
                bg-white border-gray-200 text-gray-700 focus:border-gray-400"
            />
            {dueDate && (
              <button onClick={() => setDueDate('')} className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                Clear
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Filter Bar ───────────────────────────────────────────────────
function FilterBar({ filter, setFilter, catFilter, setCatFilter, counts, categories }) {
  const statusFilters = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'completed', label: `Done (${counts.completed})` },
    { key: 'overdue', label: `Overdue (${counts.overdue})` },
  ]
  return (
    <div className="border-b dark:border-gray-700 dark:bg-gray-800 border-gray-100 bg-gray-50">
      {/* Status row */}
      <div className="flex flex-wrap gap-1 px-4 pt-2.5 pb-1.5">
        {statusFilters.map(f => (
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

      {/* Category filter row — only shown if categories exist */}
      {categories.length > 0 && (
        <div className="flex flex-wrap gap-1 px-4 pb-2.5">
          <button
            onClick={() => setCatFilter(null)}
            className={`text-xs font-medium px-3 py-1 rounded-full border transition-all ${catFilter === null
              ? 'dark:bg-gray-700 dark:border-gray-600 dark:text-white bg-white border-gray-200 text-gray-900 shadow-sm'
              : 'border-transparent dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-700'
              }`}
          >
            All
          </button>
          {categories.map(cat => {
            const col = getColor(cat.color)
            const active = catFilter === cat.id
            return (
              <button
                key={cat.id}
                onClick={() => setCatFilter(active ? null : cat.id)}
                className={`text-xs font-medium px-3 py-1 rounded-full border transition-all ${active
                  ? `${col.light} ${col.dark}`
                  : 'border-transparent dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-700'
                  }`}
              >
                {cat.name}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Sortable Task Item ───────────────────────────────────────────
function TaskItem({ task, categories, onToggle, onDelete, onEdit, onSetDueDate, onSetCategory }) {
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(task.text)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [showCatPicker, setShowCatPicker] = useState(false)
  const editRef = useRef(null)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1, zIndex: isDragging ? 10 : 'auto' }

  useEffect(() => { if (editing) editRef.current?.focus() }, [editing])

  function handleStartEdit() { if (task.completed) return; setEditText(task.text); setEditing(true) }
  function handleSave() {
    const trimmed = editText.trim()
    if (!trimmed) return handleCancel()
    if (trimmed !== task.text) onEdit(task.id, trimmed)
    setEditing(false)
  }
  function handleCancel() { setEditText(task.text); setEditing(false) }
  function handleKeyDown(e) { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') handleCancel() }

  const isDark = document.documentElement.classList.contains('dark')
  const taskCategory = categories.find(c => c.id === task.category_id) || null

  return (
    <div
      ref={setNodeRef} style={style}
      className={`group border-b last:border-none transition-colors dark:border-gray-700 dark:hover:bg-gray-700/50 border-gray-100 hover:bg-gray-50 ${isDragging ? 'dark:bg-gray-700 bg-white shadow-lg rounded-xl' : ''}`}
    >
      {/* Main row */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-1">
        <button {...attributes} {...listeners}
          className="flex-shrink-0 cursor-grab active:cursor-grabbing p-1 rounded transition-opacity touch-none opacity-100 sm:opacity-0 sm:group-hover:opacity-100 dark:text-gray-600 dark:hover:text-gray-400 text-gray-300 hover:text-gray-500"
          title="Drag to reorder" tabIndex={-1}
        >
          <DragHandleIcon />
        </button>

        <button
          onClick={() => onToggle(task.id, !task.completed)}
          className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${task.completed ? 'bg-gray-900 border-gray-900 dark:bg-white dark:border-white' : 'border-gray-300 hover:border-gray-500 dark:border-gray-600 dark:hover:border-gray-400'}`}
        >
          {task.completed && (
            <svg width="9" height="9" viewBox="0 0 9 9" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" stroke={isDark ? '#111' : 'white'}>
              <polyline points="1.5,4.5 3.5,6.5 7.5,2.5" />
            </svg>
          )}
        </button>

        {editing ? (
          <input
            ref={editRef}
            value={editText}
            onChange={e => setEditText(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleSave}
            className="flex-1 text-sm rounded-md px-2 py-0.5 outline-none transition-colors dark:bg-gray-600 dark:border-gray-500 dark:text-white bg-white border border-gray-300 text-gray-900 focus:border-gray-500"
          />
        ) : (
          <span
            onDoubleClick={handleStartEdit}
            title={task.completed ? '' : 'Double-click to edit'}
            className={`flex-1 text-sm leading-snug transition-all select-none ${task.completed ? 'line-through dark:text-gray-600 text-gray-300 cursor-default' : 'dark:text-gray-200 text-gray-800 cursor-text'}`}
          >
            {task.text}
          </span>
        )}

        {!editing && (
          <div className="flex items-center gap-1 flex-shrink-0 ml-auto">
            <span className="text-[11px] font-mono w-[44px] text-right dark:text-gray-600 text-gray-300">{fmtTime(task.created_at)}</span>

            {/* Category button */}
            {!task.completed && (
              <button
                onClick={() => { setShowCatPicker(s => !s); setShowDatePicker(false) }}
                className={`w-6 h-6 rounded flex items-center justify-center transition-all ${showCatPicker || task.category_id ? 'opacity-100 dark:text-blue-400 text-blue-400' : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:text-blue-400 text-gray-300 hover:text-blue-400'}`}
                title={task.category_id ? 'Change category' : 'Set category'}
              >
                <TagIcon />
              </button>
            )}

            {/* Calendar button */}
            {!task.completed && (
              <button
                onClick={() => { setShowDatePicker(s => !s); setShowCatPicker(false) }}
                className={`w-6 h-6 rounded flex items-center justify-center transition-all ${showDatePicker || task.due_date ? 'opacity-100 dark:text-blue-400 text-blue-400' : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:text-blue-400 text-gray-300 hover:text-blue-400'}`}
                title={task.due_date ? 'Change due date' : 'Set due date'}
              >
                <CalendarIcon />
              </button>
            )}

            {/* Edit button */}
            <button
              onClick={handleStartEdit}
              disabled={task.completed}
              className={`w-6 h-6 rounded flex items-center justify-center transition-all ${task.completed ? 'invisible' : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:bg-blue-900/40 dark:hover:text-blue-400 text-gray-300 hover:bg-blue-50 hover:text-blue-400'}`}
              title="Edit task"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 1.5l2 2-6 6H2.5v-2l6-6z" /></svg>
            </button>

            {/* Delete button */}
            <button
              onClick={() => onDelete(task.id)}
              className="w-6 h-6 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all dark:text-gray-600 dark:hover:bg-red-900/40 dark:hover:text-red-400 text-gray-300 hover:bg-red-50 hover:text-red-400"
              title="Delete task"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><line x1="2" y1="2" x2="10" y2="10" /><line x1="10" y1="2" x2="2" y2="10" /></svg>
            </button>
          </div>
        )}

        {editing && (
          <div className="flex gap-1 flex-shrink-0 ml-auto">
            <button onMouseDown={e => { e.preventDefault(); handleSave() }} className="text-[11px] font-medium px-2 py-0.5 rounded transition-colors dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 bg-gray-900 text-white hover:bg-gray-700">Save</button>
            <button onMouseDown={e => { e.preventDefault(); handleCancel() }} className="text-[11px] font-medium px-2 py-0.5 rounded transition-colors dark:border-gray-600 dark:text-gray-400 dark:hover:text-gray-200 border border-gray-200 text-gray-400 hover:text-gray-600">Cancel</button>
          </div>
        )}
      </div>

      {/* Badges + pickers row */}
      <div className="flex flex-wrap items-center gap-2 pl-10 pr-3 pb-2.5 min-h-[24px]">
        {taskCategory && (
          <CategoryBadge
            category={taskCategory}
            completed={task.completed}
            onClear={() => onSetCategory(task.id, null)}
          />
        )}

        {task.due_date && (
          <DueDateBadge
            dateStr={task.due_date}
            completed={task.completed}
            onClear={() => onSetDueDate(task.id, null)}
          />
        )}

        {showCatPicker && !task.completed && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <CategoryPicker
              value={task.category_id}
              categories={categories}
              onChange={id => { onSetCategory(task.id, id); if (id) setShowCatPicker(false) }}
            />
            <button onClick={() => setShowCatPicker(false)} className="text-xs dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-600">Done</button>
          </div>
        )}

        {showDatePicker && !task.completed && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              defaultValue={task.due_date || ''}
              min={todayStr()}
              onChange={e => onSetDueDate(task.id, e.target.value || null)}
              className="text-xs rounded-lg px-2 py-0.5 outline-none border transition-colors dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 bg-white border-gray-200 text-gray-700 focus:border-gray-400"
            />
            <button onClick={() => setShowDatePicker(false)} className="text-xs dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-600">Done</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Task List with DnD ───────────────────────────────────────────
function TaskList({ tasks, categories, onToggle, onDelete, onEdit, onReorder, onSetDueDate, onSetCategory, loading }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  if (loading) return <div className="text-center py-16 text-sm dark:text-gray-600 text-gray-300">Loading tasks...</div>
  if (tasks.length === 0) return <div className="text-center py-16 text-sm dark:text-gray-600 text-gray-300">No tasks yet. Add one above 👆</div>

  function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return
    const oldIndex = tasks.findIndex(t => t.id === active.id)
    const newIndex = tasks.findIndex(t => t.id === over.id)
    onReorder(arrayMove(tasks, oldIndex, newIndex))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div>
          {tasks.map(t => (
            <TaskItem
              key={t.id}
              task={t}
              categories={categories}
              onToggle={onToggle}
              onDelete={onDelete}
              onEdit={onEdit}
              onSetDueDate={onSetDueDate}
              onSetCategory={onSetCategory}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

// ── Footer ───────────────────────────────────────────────────────
function Footer({ tasks, onClearCompleted }) {
  const active = tasks.filter(t => !t.completed).length
  const completed = tasks.filter(t => t.completed).length
  return (
    <div className="flex justify-between items-center px-4 py-3 border-t dark:border-gray-700 dark:bg-gray-800 border-gray-100 bg-gray-50">
      <span className="text-xs dark:text-gray-500 text-gray-400">
        {active === 0 && tasks.length > 0 ? 'All done! 🎉' : `${active} task${active !== 1 ? 's' : ''} remaining`}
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

// ── App ──────────────────────────────────────────────────────────
export default function App() {
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [filter, setFilter] = useState('all')
  const [catFilter, setCatFilter] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showCatMgr, setShowCatMgr] = useState(false)
  const [dark, setDark] = useDarkMode()

  useEffect(() => { fetchAll() }, [])

  async function fetchAll() {
    try {
      setLoading(true)
      const [tasksRes, catsRes] = await Promise.all([fetch(API), fetch(CAT_API)])
      if (!tasksRes.ok || !catsRes.ok) throw new Error('Failed to fetch')
      const [tasksData, catsData] = await Promise.all([tasksRes.json(), catsRes.json()])
      setTasks(tasksData)
      setCategories(catsData)
      setError(null)
    } catch { setError('Could not load data. Check your connection.') }
    finally { setLoading(false) }
  }

  // ── Category CRUD ────────────────────────────────────────────
  async function addCategory(name, color) {
    try {
      const res = await fetch(CAT_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, color })
      })
      if (!res.ok) throw new Error()
      const cat = await res.json()
      setCategories(prev => [...prev, cat])
    } catch { setError('Could not add category.') }
  }

  async function deleteCategory(id) {
    setCategories(prev => prev.filter(c => c.id !== id))
    // Optimistically clear category_id from any tasks using it
    setTasks(prev => prev.map(t => t.category_id === id ? { ...t, category_id: null } : t))
    try {
      const res = await fetch(CAT_API, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  // ── Task CRUD ────────────────────────────────────────────────
  async function addTask(text, dueDate, category_id) {
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, due_date: dueDate || null, category_id: category_id || null })
      })
      if (!res.ok) throw new Error()
      const newTask = await res.json();
      setTasks(prev => [newTask, ...prev])
    } catch { setError('Could not add task.') }
  }

  async function toggleTask(id, completed) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed } : t))
    try {
      const res = await fetch(API, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, completed }) })
      if (!res.ok) throw new Error()
    } catch { setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !completed } : t)) }
  }

  async function deleteTask(id) {
    setTasks(prev => prev.filter(t => t.id !== id))
    try {
      const res = await fetch(API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function editTask(id, text) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, text } : t))
    try {
      const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, text }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function setDueDate(id, due_date) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, due_date } : t))
    try {
      const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, due_date }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function setCategory(id, category_id) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, category_id } : t))
    try {
      const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, category_id }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function reorderTasks(reordered) {
    setTasks(reordered)
    try {
      const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderedIds: reordered.map(t => t.id) }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function clearCompleted() {
    setTasks(prev => prev.filter(t => !t.completed))
    try {
      const res = await fetch(API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clearCompleted: true }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  function isOverdue(task) {
    if (!task.due_date || task.completed) return false
    const datePart = task.due_date.includes('T') ? task.due_date.split('T')[0] : task.due_date
    const due = new Date(datePart + 'T00:00:00')
    if (isNaN(due.getTime())) return false
    const today = new Date(); today.setHours(0, 0, 0, 0)
    return due < today
  }

  const filtered = tasks.filter(t => {
    const matchStatus =
      filter === 'active' ? !t.completed :
        filter === 'completed' ? t.completed :
          filter === 'overdue' ? isOverdue(t) : true
    const matchCat = catFilter === null || t.category_id === catFilter
    return matchStatus && matchCat
  })

  const base = catFilter === null ? tasks : tasks.filter(t => t.category_id === catFilter)
  const counts = {
    all: base.length,
    active: base.filter(t => !t.completed).length,
    completed: base.filter(t => t.completed).length,
    overdue: base.filter(t => isOverdue(t)).length,
  }

  return (
    <div className="min-h-screen px-4 py-12 transition-colors dark:bg-gray-900 bg-gray-50">
      <div className="max-w-lg mx-auto">
        <Header dark={dark} onToggleDark={() => setDark(d => !d)} onOpenCategories={() => setShowCatMgr(true)} />

        {error && (
          <div className="mb-4 text-xs text-red-400 bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-center dark:bg-red-900/20 dark:border-red-900/40">
            {error}
          </div>
        )}

        <div className="border rounded-2xl overflow-hidden shadow-sm transition-colors dark:bg-gray-800 dark:border-gray-700 bg-white border-gray-200">
          <TaskInput onAdd={addTask} loading={loading} categories={categories} />
          <FilterBar
            filter={filter} setFilter={setFilter}
            catFilter={catFilter} setCatFilter={setCatFilter}
            counts={counts} categories={categories}
          />
          <TaskList
            tasks={filtered}
            categories={categories}
            onToggle={toggleTask}
            onDelete={deleteTask}
            onEdit={editTask}
            onReorder={reorderTasks}
            onSetDueDate={setDueDate}
            onSetCategory={setCategory}
            loading={loading}
          />
          <Footer tasks={tasks} onClearCompleted={clearCompleted} />
        </div>

        <p className="text-center text-xs mt-4 dark:text-gray-700 text-gray-300">
          Hold & drag to reorder · Double-click to edit
        </p>
      </div>

      {showCatMgr && (
        <ManageCategoriesModal
          categories={categories}
          onAdd={addCategory}
          onDelete={deleteCategory}
          onClose={() => setShowCatMgr(false)}
        />
      )}
    </div>
  )
}