import { useState, useEffect, useRef } from 'react'
import {
  DndContext, closestCenter,
  PointerSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors,
} from '@dnd-kit/core'
import {
  arrayMove, SortableContext,
  useSortable, verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

const API = '/api/tasks'
const CAT_API = '/api/categories'
const AUTH_API = '/api/auth'

// Attach JWT token to every request automatically
function authFetch(url, options = {}) {
  const token = localStorage.getItem('stm_token')
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
}

// ── Color palette ────────────────────────────────────────────────
export const COLOR_OPTIONS = [
  { key: 'violet', light: 'bg-violet-50 text-violet-600 border-violet-200', dark: 'dark:bg-violet-900/20 dark:text-violet-400 dark:border-violet-800/40', dot: 'bg-violet-400', activeSidebar: 'bg-violet-500/10 text-violet-400 dark:bg-violet-500/10 dark:text-violet-400' },
  { key: 'sky', light: 'bg-sky-50 text-sky-600 border-sky-200', dark: 'dark:bg-sky-900/20 dark:text-sky-400 dark:border-sky-800/40', dot: 'bg-sky-400', activeSidebar: 'bg-sky-500/10 text-sky-400 dark:bg-sky-500/10 dark:text-sky-400' },
  { key: 'emerald', light: 'bg-emerald-50 text-emerald-600 border-emerald-200', dark: 'dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800/40', dot: 'bg-emerald-400', activeSidebar: 'bg-emerald-500/10 text-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-400' },
  { key: 'orange', light: 'bg-orange-50 text-orange-500 border-orange-200', dark: 'dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800/40', dot: 'bg-orange-400', activeSidebar: 'bg-orange-500/10 text-orange-500 dark:bg-orange-500/10 dark:text-orange-400' },
  { key: 'rose', light: 'bg-rose-50 text-rose-500 border-rose-200', dark: 'dark:bg-rose-900/20 dark:text-rose-400 dark:border-rose-800/40', dot: 'bg-rose-400', activeSidebar: 'bg-rose-500/10 text-rose-500 dark:bg-rose-500/10 dark:text-rose-400' },
  { key: 'amber', light: 'bg-amber-50 text-amber-500 border-amber-200', dark: 'dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800/40', dot: 'bg-amber-400', activeSidebar: 'bg-amber-500/10 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400' },
  { key: 'teal', light: 'bg-teal-50 text-teal-600 border-teal-200', dark: 'dark:bg-teal-900/20 dark:text-teal-400 dark:border-teal-800/40', dot: 'bg-teal-400', activeSidebar: 'bg-teal-500/10 text-teal-500 dark:bg-teal-500/10 dark:text-teal-400' },
  { key: 'indigo', light: 'bg-indigo-50 text-indigo-600 border-indigo-200', dark: 'dark:bg-indigo-900/20 dark:text-indigo-400 dark:border-indigo-800/40', dot: 'bg-indigo-400', activeSidebar: 'bg-indigo-500/10 text-indigo-500 dark:bg-indigo-500/10 dark:text-indigo-400' },
]
function getColor(key) { return COLOR_OPTIONS.find(c => c.key === key) || COLOR_OPTIONS[0] }

// ── Helpers ──────────────────────────────────────────────────────
function fmtTime(ts) {
  const d = new Date(ts), now = new Date()
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}
function fmtDueDate(dateStr) {
  if (!dateStr) return null
  const datePart = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null
  const due = new Date(datePart + 'T00:00:00')
  if (isNaN(due.getTime())) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate())
  const diff = Math.round((dueDay - today) / 86400000)
  if (diff < 0) return { label: `Overdue by ${Math.abs(diff)}d`, color: 'overdue' }
  if (diff === 0) return { label: 'Due today', color: 'today' }
  if (diff === 1) return { label: 'Due tomorrow', color: 'soon' }
  if (diff <= 7) return { label: `Due in ${diff}d`, color: 'soon' }
  return { label: due.toLocaleDateString([], { month: 'short', day: 'numeric' }), color: 'normal' }
}
function todayStr() { return new Date().toISOString().split('T')[0] }

// ── Dark mode ────────────────────────────────────────────────────
function useDarkMode() {
  const [dark, setDark] = useState(() => {
    const s = localStorage.getItem('stm_dark_mode')
    return s !== null ? s === 'true' : window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    localStorage.setItem('stm_dark_mode', dark)
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  return [dark, setDark]
}

// ── Icons ────────────────────────────────────────────────────────
const SunIcon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>
const MoonIcon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
const DragHandleIcon = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><line x1="3" y1="4" x2="11" y2="4" /><line x1="3" y1="7" x2="11" y2="7" /><line x1="3" y1="10" x2="11" y2="10" /></svg>
const CalendarIcon = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
const XSmallIcon = () => <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="1" y1="1" x2="9" y2="9" /><line x1="9" y1="1" x2="1" y2="9" /></svg>
const TagIcon = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
const PlusIcon = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
const CheckAllIcon = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
const InboxIcon = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>
const AlertIcon = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
const MenuIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>

// ── Due Date Badge ────────────────────────────────────────────────
function DueDateBadge({ dateStr, completed, onClear }) {
  const info = fmtDueDate(dateStr)
  if (!info) return null
  const cm = {
    overdue: 'bg-red-50 text-red-500 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/40',
    today: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800/40',
    soon: 'bg-blue-50 text-blue-500 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800/40',
    normal: 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/60 dark:text-gray-400 dark:border-gray-600',
  }
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap ${completed ? 'opacity-40' : ''} ${cm[info.color]}`}>
      <CalendarIcon />{info.label}
      {!completed && onClear && <button onClick={e => { e.stopPropagation(); onClear() }} className="ml-0.5 hover:opacity-70"><XSmallIcon /></button>}
    </span>
  )
}

// ── Category Badge ────────────────────────────────────────────────
function CategoryBadge({ category, completed, onClear }) {
  if (!category) return null
  const col = getColor(category.color)
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap ${completed ? 'opacity-40' : ''} ${col.light} ${col.dark}`}>
      {category.name}
      {!completed && onClear && <button onClick={e => { e.stopPropagation(); onClear() }} className="ml-0.5 hover:opacity-70"><XSmallIcon /></button>}
    </span>
  )
}

// ── Category Picker (used in TaskInput + TaskItem) ────────────────
function CategoryPicker({ value, categories, onChange }) {
  if (categories.length === 0)
    return <span className="text-[11px] text-gray-400 dark:text-gray-500 italic">No categories yet.</span>
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {categories.map(cat => {
        const col = getColor(cat.color)
        const active = value === cat.id
        return (
          <button key={cat.id} type="button" onClick={() => onChange(active ? null : cat.id)}
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border transition-all
              ${active ? `${col.light} ${col.dark}` : 'border-gray-200 text-gray-400 hover:text-gray-600 dark:border-gray-600 dark:text-gray-500 dark:hover:text-gray-300'}`}>
            {cat.name}
          </button>
        )
      })}
    </div>
  )
}

// ── Manage Categories Modal ───────────────────────────────────────
function ManageCategoriesModal({ categories, onAdd, onDelete, onClose }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('violet')
  const [err, setErr] = useState('')
  const inputRef = useRef(null)
  useEffect(() => { inputRef.current?.focus() }, [])

  function handleAdd() {
    const trimmed = name.trim()
    if (!trimmed) { setErr('Name is required.'); return }
    if (categories.some(c => c.name.toLowerCase() === trimmed.toLowerCase())) { setErr('Already exists.'); return }
    onAdd(trimmed, color); setName(''); setColor('violet'); setErr('')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-sm rounded-2xl shadow-2xl border dark:bg-gray-800 dark:border-gray-700 bg-white border-gray-200">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b dark:border-gray-700 border-gray-100">
          <div className="flex items-center gap-2 dark:text-white text-gray-900">
            <TagIcon /><h2 className="text-sm font-semibold">Manage Categories</h2>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-full flex items-center justify-center dark:text-gray-400 dark:hover:bg-gray-700 text-gray-400 hover:bg-gray-100 transition-colors"><XSmallIcon /></button>
        </div>
        <div className="p-5 space-y-5">
          <div className="space-y-3">
            <p className="text-xs font-semibold dark:text-gray-400 text-gray-500 uppercase tracking-wider">New category</p>
            <input ref={inputRef} type="text" placeholder="Category name..." value={name} maxLength={50}
              onChange={e => { setName(e.target.value); setErr('') }}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              className="w-full text-sm rounded-lg px-3 py-2 outline-none border transition-colors dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400 bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400" />
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_OPTIONS.map(c => (
                <button key={c.key} type="button" onClick={() => setColor(c.key)} title={c.key}
                  className={`w-6 h-6 rounded-full transition-all ${c.dot} ${color === c.key ? 'ring-2 ring-offset-2 ring-gray-400 dark:ring-offset-gray-800 scale-110' : 'opacity-50 hover:opacity-100'}`} />
              ))}
            </div>
            <div className="flex items-center gap-3 min-h-[20px]">
              {name.trim() && <span className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded border ${getColor(color).light} ${getColor(color).dark}`}>{name.trim()}</span>}
              {err && <p className="text-[11px] text-red-400">{err}</p>}
            </div>
            <button onClick={handleAdd} className="w-full text-sm font-medium rounded-lg py-2 transition-all active:scale-95 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 bg-gray-900 text-white hover:bg-gray-700">
              Add category
            </button>
          </div>
          {categories.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold dark:text-gray-400 text-gray-500 uppercase tracking-wider">Existing</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {categories.map(cat => {
                  const col = getColor(cat.color)
                  return (
                    <div key={cat.id} className="flex items-center justify-between px-3 py-2 rounded-lg dark:bg-gray-700/50 bg-gray-50">
                      <span className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded border ${col.light} ${col.dark}`}>{cat.name}</span>
                      <button onClick={() => onDelete(cat.id)} className="text-[11px] font-medium px-2 py-0.5 rounded transition-colors dark:text-gray-500 dark:hover:text-red-400 dark:hover:bg-red-900/30 text-gray-400 hover:text-red-400 hover:bg-red-50">Delete</button>
                    </div>
                  )
                })}
              </div>
              <p className="text-[11px] dark:text-gray-600 text-gray-300">Deleting removes it from all tasks.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Sidebar ───────────────────────────────────────────────────────
function Sidebar({ dark, onToggleDark, filter, setFilter, catFilter, setCatFilter, counts, categories, tasks, onOpenCatMgr, isOpen, onClose, user, onLogout }) {
  const overdueCount = counts.overdue

  const statusItems = [
    { key: 'all', label: 'All tasks', icon: <InboxIcon />, count: counts.all },
    { key: 'active', label: 'Active', icon: <InboxIcon />, count: counts.active },
    { key: 'completed', label: 'Done', icon: <CheckAllIcon />, count: counts.completed },
    { key: 'overdue', label: 'Overdue', icon: <AlertIcon />, count: counts.overdue, danger: true },
  ]

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={onClose} />
      )}

      {/* Sidebar panel */}
      <aside className={`
        fixed top-0 left-0 h-full z-30 w-64 flex flex-col
        transition-transform duration-300 ease-in-out
        dark:bg-gray-900 dark:border-gray-800 bg-gray-50 border-r border-gray-200
        lg:static lg:translate-x-0 lg:z-auto lg:h-auto lg:min-h-screen
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>

        {/* Logo area */}
        <div className="px-5 pt-6 pb-4 border-b dark:border-gray-800 border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-sm font-bold tracking-tight dark:text-white text-gray-900">Smart Tasks</h1>
              <p className="text-[11px] mt-0.5 dark:text-gray-500 text-gray-400">Stay focused. Ship things.</p>
            </div>
            <button onClick={onToggleDark}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-colors dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
              title={dark ? 'Light mode' : 'Dark mode'}>
              {dark ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>

        {/* Status filters */}
        <nav className="px-3 pt-4 pb-2">
          <p className="text-[10px] font-semibold uppercase tracking-widest px-2 mb-1.5 dark:text-gray-600 text-gray-400">Views</p>
          {statusItems.map(item => {
            const active = filter === item.key && catFilter === null
            return (
              <button key={item.key}
                onClick={() => { setFilter(item.key); setCatFilter(null); onClose() }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium mb-0.5 transition-all
                  ${active
                    ? 'dark:bg-gray-800 dark:text-white bg-white text-gray-900 shadow-sm border dark:border-gray-700 border-gray-200'
                    : item.danger && overdueCount > 0
                      ? 'dark:text-red-400/70 dark:hover:bg-gray-800 dark:hover:text-red-400 text-red-400/70 hover:bg-white hover:text-red-500 hover:shadow-sm'
                      : 'dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200 text-gray-500 hover:bg-white hover:text-gray-800 hover:shadow-sm'
                  }`}>
                <span className="flex items-center gap-2.5">{item.icon}{item.label}</span>
                {item.count > 0 && (
                  <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full
                    ${active ? 'dark:bg-gray-700 dark:text-gray-300 bg-gray-100 text-gray-600'
                      : item.danger && overdueCount > 0 ? 'text-red-400 dark:text-red-400'
                        : 'dark:text-gray-500 text-gray-400'}`}>
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Divider */}
        <div className="mx-4 border-t dark:border-gray-800 border-gray-200 my-1" />

        {/* Categories */}
        <nav className="px-3 pt-2 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between px-2 mb-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest dark:text-gray-600 text-gray-400">Categories</p>
            <button onClick={onOpenCatMgr}
              className="w-5 h-5 rounded flex items-center justify-center transition-colors dark:text-gray-600 dark:hover:text-gray-300 text-gray-400 hover:text-gray-700"
              title="Manage categories">
              <PlusIcon />
            </button>
          </div>

          {categories.length === 0 ? (
            <button onClick={onOpenCatMgr}
              className="w-full text-left px-3 py-2 rounded-lg text-[12px] transition-colors dark:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-400 text-gray-400 hover:bg-white hover:text-gray-600 hover:shadow-sm">
              + Create your first category
            </button>
          ) : (
            <>
              {/* "All categories" option — only shown when a cat filter is active */}
              {catFilter !== null && (
                <button
                  onClick={() => { setCatFilter(null); onClose() }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium mb-0.5 transition-all dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200 text-gray-500 hover:bg-white hover:text-gray-800 hover:shadow-sm">
                  <span className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-gray-300 dark:bg-gray-600 flex-shrink-0" />
                    All categories
                  </span>
                </button>
              )}
              {categories.map(cat => {
                const col = getColor(cat.color)
                const active = catFilter === cat.id
                const catCount = tasks.filter(t => t.category_id === cat.id).length
                return (
                  <button key={cat.id}
                    onClick={() => { setCatFilter(active ? null : cat.id); setFilter('all'); onClose() }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium mb-0.5 transition-all
                      ${active
                        ? `${col.activeSidebar} shadow-sm`
                        : 'dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200 text-gray-500 hover:bg-white hover:text-gray-800 hover:shadow-sm'
                      }`}>
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${col.dot}`} />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    {catCount > 0 && (
                      <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ${active ? 'opacity-70' : 'dark:text-gray-500 text-gray-400'}`}>
                        {catCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </>
          )}
        </nav>

        {/* Bottom: manage categories + user info + logout */}
        <div className="px-4 py-4 border-t dark:border-gray-800 border-gray-200 space-y-1">
          <button onClick={onOpenCatMgr}
            className="w-full text-xs font-medium flex items-center gap-2 px-3 py-2 rounded-lg transition-colors dark:text-gray-500 dark:hover:bg-gray-800 dark:hover:text-gray-300 text-gray-400 hover:bg-white hover:text-gray-600 hover:shadow-sm">
            <TagIcon /> Manage categories
          </button>

          {/* User info + logout */}
          {user && (
            <div className="mt-2 pt-3 border-t dark:border-gray-800 border-gray-200">
              <div className="flex items-center gap-2.5 px-2 mb-2">
                <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                  <span className="text-[11px] font-semibold dark:text-gray-300 text-gray-600">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate dark:text-gray-300 text-gray-700">{user.name}</p>
                  <p className="text-[11px] truncate dark:text-gray-600 text-gray-400">{user.email}</p>
                </div>
              </div>
              <button onClick={onLogout}
                className="w-full text-xs font-medium flex items-center gap-2 px-3 py-2 rounded-lg transition-colors dark:text-gray-500 dark:hover:bg-gray-800 dark:hover:text-red-400 text-gray-400 hover:bg-white hover:text-red-500 hover:shadow-sm">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}

// ── Task Input ────────────────────────────────────────────────────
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
    setText(''); setDueDate(''); setShowDate(false); setCategoryId(null)
  }

  return (
    <div className="border-b dark:border-gray-700 border-gray-100">
      <div className="flex gap-2 p-4 pb-3">
        <input ref={inputRef} type="text" placeholder="Add a new task..."
          value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
          className="flex-1 text-sm rounded-lg px-3 py-2 outline-none border transition-colors dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400 bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400" />
        <button onClick={handleAdd} disabled={loading}
          className="text-sm font-medium rounded-lg px-4 py-2 transition-all whitespace-nowrap active:scale-95 disabled:opacity-50 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 bg-gray-900 text-white hover:bg-gray-700">
          Add task
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <CategoryPicker value={categoryId} categories={categories} onChange={setCategoryId} />
        {categories.length > 0 && <span className="text-gray-200 dark:text-gray-700 select-none">|</span>}
        <button onClick={() => setShowDate(s => !s)}
          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-all
            ${showDate ? 'dark:bg-blue-900/30 dark:border-blue-700 dark:text-blue-400 bg-blue-50 border-blue-200 text-blue-500'
              : 'dark:border-gray-600 dark:text-gray-500 dark:hover:text-gray-300 border-gray-200 text-gray-400 hover:text-gray-600'}`}>
          <CalendarIcon />{showDate ? 'Hide date' : 'Add due date'}
        </button>
        {showDate && (
          <div className="flex items-center gap-2">
            <input type="date" value={dueDate} min={todayStr()} onChange={e => setDueDate(e.target.value)}
              className="text-xs rounded-lg px-2 py-1 outline-none border transition-colors dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 bg-white border-gray-200 text-gray-700 focus:border-gray-400" />
            {dueDate && <button onClick={() => setDueDate('')} className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">Clear</button>}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Task Item ─────────────────────────────────────────────────────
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
  function handleSave() { const t = editText.trim(); if (!t) return handleCancel(); if (t !== task.text) onEdit(task.id, t); setEditing(false) }
  function handleCancel() { setEditText(task.text); setEditing(false) }
  function handleKeyDown(e) { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') handleCancel() }

  const isDark = document.documentElement.classList.contains('dark')
  const taskCategory = categories.find(c => c.id === task.category_id) || null

  return (
    <div ref={setNodeRef} style={style}
      className={`group border-b last:border-none transition-colors dark:border-gray-700 dark:hover:bg-gray-700/40 border-gray-100 hover:bg-gray-50 ${isDragging ? 'dark:bg-gray-700 bg-white shadow-lg rounded-xl' : ''}`}>
      <div className="flex items-center gap-2 px-3 pt-3 pb-1">
        <button {...attributes} {...listeners}
          className="flex-shrink-0 cursor-grab active:cursor-grabbing p-1 rounded touch-none opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity dark:text-gray-600 dark:hover:text-gray-400 text-gray-300 hover:text-gray-500"
          tabIndex={-1} title="Drag to reorder">
          <DragHandleIcon />
        </button>
        <button onClick={() => onToggle(task.id, !task.completed)}
          className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${task.completed ? 'bg-gray-900 border-gray-900 dark:bg-white dark:border-white' : 'border-gray-300 hover:border-gray-500 dark:border-gray-600 dark:hover:border-gray-400'}`}>
          {task.completed && <svg width="9" height="9" viewBox="0 0 9 9" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" stroke={isDark ? '#111' : 'white'}><polyline points="1.5,4.5 3.5,6.5 7.5,2.5" /></svg>}
        </button>
        {editing
          ? <input ref={editRef} value={editText} onChange={e => setEditText(e.target.value)} onKeyDown={handleKeyDown} onBlur={handleSave}
            className="flex-1 text-sm rounded-md px-2 py-0.5 outline-none border transition-colors dark:bg-gray-600 dark:border-gray-500 dark:text-white bg-white border-gray-300 text-gray-900 focus:border-gray-500" />
          : <span onDoubleClick={handleStartEdit} title={task.completed ? '' : 'Double-click to edit'}
            className={`flex-1 text-sm leading-snug select-none ${task.completed ? 'line-through dark:text-gray-600 text-gray-300 cursor-default' : 'dark:text-gray-200 text-gray-800 cursor-text'}`}>
            {task.text}
          </span>
        }
        {!editing && (
          <div className="flex items-center gap-1 flex-shrink-0 ml-auto">

            {!task.completed && (
              <button onClick={() => { setShowCatPicker(s => !s); setShowDatePicker(false) }}
                className={`w-6 h-6 rounded flex items-center justify-center transition-all ${showCatPicker || task.category_id ? 'opacity-100 dark:text-blue-400 text-blue-400' : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:text-blue-400 text-gray-300 hover:text-blue-400'}`}
                title={task.category_id ? 'Change category' : 'Set category'}>
                <TagIcon />
              </button>
            )}
            {!task.completed && (
              <button onClick={() => { setShowDatePicker(s => !s); setShowCatPicker(false) }}
                className={`w-6 h-6 rounded flex items-center justify-center transition-all ${showDatePicker || task.due_date ? 'opacity-100 dark:text-blue-400 text-blue-400' : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:text-blue-400 text-gray-300 hover:text-blue-400'}`}
                title={task.due_date ? 'Change due date' : 'Set due date'}>
                <CalendarIcon />
              </button>
            )}
            <button onClick={handleStartEdit} disabled={task.completed}
              className={`w-6 h-6 rounded flex items-center justify-center transition-all ${task.completed ? 'invisible' : 'opacity-0 group-hover:opacity-100 dark:text-gray-600 dark:hover:bg-blue-900/40 dark:hover:text-blue-400 text-gray-300 hover:bg-blue-50 hover:text-blue-400'}`}
              title="Edit task">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 1.5l2 2-6 6H2.5v-2l6-6z" /></svg>
            </button>
            <span className="text-[11px] font-mono w-[44px] text-right dark:text-gray-600 text-gray-300">{fmtTime(task.created_at)}</span>
            <button onClick={() => onDelete(task.id)}
              className="w-6 h-6 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all dark:text-gray-600 dark:hover:bg-red-900/40 dark:hover:text-red-400 text-gray-300 hover:bg-red-50 hover:text-red-400"
              title="Delete task">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><line x1="2" y1="2" x2="10" y2="10" /><line x1="10" y1="2" x2="2" y2="10" /></svg>
            </button>
          </div>
        )}
        {editing && (
          <div className="flex gap-1 flex-shrink-0 ml-auto">
            <button onMouseDown={e => { e.preventDefault(); handleSave() }} className="text-[11px] font-medium px-2 py-0.5 rounded dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 bg-gray-900 text-white hover:bg-gray-700 transition-colors">Save</button>
            <button onMouseDown={e => { e.preventDefault(); handleCancel() }} className="text-[11px] font-medium px-2 py-0.5 rounded border dark:border-gray-600 dark:text-gray-400 dark:hover:text-gray-200 border-gray-200 text-gray-400 hover:text-gray-600 transition-colors">Cancel</button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-10 pr-3 pb-2.5 min-h-[24px]">
        {taskCategory && <CategoryBadge category={taskCategory} completed={task.completed} onClear={() => onSetCategory(task.id, null)} />}
        {task.due_date && <DueDateBadge dateStr={task.due_date} completed={task.completed} onClear={() => onSetDueDate(task.id, null)} />}
        {showCatPicker && !task.completed && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <CategoryPicker value={task.category_id} categories={categories} onChange={id => { onSetCategory(task.id, id); if (id) setShowCatPicker(false) }} />
            <button onClick={() => setShowCatPicker(false)} className="text-xs dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-600">Done</button>
          </div>
        )}
        {showDatePicker && !task.completed && (
          <div className="flex items-center gap-2">
            <input type="date" defaultValue={task.due_date || ''} min={todayStr()} onChange={e => onSetDueDate(task.id, e.target.value || null)}
              className="text-xs rounded-lg px-2 py-0.5 outline-none border transition-colors dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 bg-white border-gray-200 text-gray-700 focus:border-gray-400" />
            <button onClick={() => setShowDatePicker(false)} className="text-xs dark:text-gray-500 dark:hover:text-gray-300 text-gray-400 hover:text-gray-600">Done</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Task List ─────────────────────────────────────────────────────
function TaskList({ tasks, categories, onToggle, onDelete, onEdit, onReorder, onSetDueDate, onSetCategory, loading }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  if (loading) return <div className="text-center py-20 text-sm dark:text-gray-600 text-gray-300">Loading tasks…</div>
  if (tasks.length === 0) return <div className="text-center py-20 text-sm dark:text-gray-600 text-gray-300">No tasks here. Add one above 👆</div>

  function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return
    const oi = tasks.findIndex(t => t.id === active.id)
    const ni = tasks.findIndex(t => t.id === over.id)
    onReorder(arrayMove(tasks, oi, ni))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div>
          {tasks.map(t => (
            <TaskItem key={t.id} task={t} categories={categories}
              onToggle={onToggle} onDelete={onDelete} onEdit={onEdit}
              onSetDueDate={onSetDueDate} onSetCategory={onSetCategory} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

// ── Footer ────────────────────────────────────────────────────────
function Footer({ tasks, onClearCompleted }) {
  const active = tasks.filter(t => !t.completed).length
  const completed = tasks.filter(t => t.completed).length
  return (
    <div className="flex justify-between items-center px-4 py-3 border-t dark:border-gray-700 dark:bg-gray-800/50 border-gray-100 bg-gray-50">
      <span className="text-xs dark:text-gray-500 text-gray-400">
        {active === 0 && tasks.length > 0 ? 'All done! 🎉' : `${active} task${active !== 1 ? 's' : ''} remaining`}
      </span>
      <button onClick={onClearCompleted} disabled={completed === 0}
        className="text-xs font-medium px-2.5 py-1 rounded transition-all dark:text-gray-500 dark:hover:text-red-400 dark:hover:bg-red-900/30 text-gray-400 hover:text-red-400 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-gray-400 disabled:hover:bg-transparent dark:disabled:hover:text-gray-500 dark:disabled:hover:bg-transparent">
        Clear completed
      </button>
    </div>
  )
}

// ── App ───────────────────────────────────────────────────────────
function TaskApp({ user, onLogout }) {
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [filter, setFilter] = useState('all')
  const [catFilter, setCatFilter] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showCatMgr, setShowCatMgr] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dark, setDark] = useDarkMode()

  useEffect(() => { fetchAll() }, [])

  async function fetchAll() {
    try {
      setLoading(true)
      const [tr, cr] = await Promise.all([authFetch(API), authFetch(CAT_API)])
      if (!tr.ok || !cr.ok) throw new Error()
      const [td, cd] = await Promise.all([tr.json(), cr.json()])
      setTasks(td); setCategories(cd); setError(null)
    } catch { setError('Could not load data. Check your connection.') }
    finally { setLoading(false) }
  }

  async function addCategory(name, color) {
    try {
      const res = await authFetch(CAT_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, color }) })
      if (!res.ok) throw new Error()
      const newCategory = await res.json()
      setCategories(prev => [...prev, newCategory])
    } catch { setError('Could not add category.') }
  }

  async function deleteCategory(id) {
    setCategories(prev => prev.filter(c => c.id !== id))
    setTasks(prev => prev.map(t => t.category_id === id ? { ...t, category_id: null } : t))
    try {
      const res = await authFetch(CAT_API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function addTask(text, dueDate, category_id) {
    try {
      const res = await authFetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, due_date: dueDate || null, category_id: category_id || null }) })
      if (!res.ok) throw new Error()
      const newTask = await res.json()
      setTasks(prev => [newTask, ...prev])
    } catch { setError('Could not add task.') }
  }

  async function toggleTask(id, completed) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed } : t))
    try {
      const res = await authFetch(API, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, completed }) })
      if (!res.ok) throw new Error()
    } catch { setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !completed } : t)) }
  }

  async function deleteTask(id) {
    setTasks(prev => prev.filter(t => t.id !== id))
    try {
      const res = await authFetch(API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function editTask(id, text) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, text } : t))
    try {
      const res = await authFetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, text }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function setDueDate(id, due_date) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, due_date } : t))
    try {
      const res = await authFetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, due_date }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function setCategory(id, category_id) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, category_id } : t))
    try {
      const res = await authFetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, category_id }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function reorderTasks(reordered) {
    setTasks(reordered)
    try {
      const res = await authFetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderedIds: reordered.map(t => t.id) }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  async function clearCompleted() {
    setTasks(prev => prev.filter(t => !t.completed))
    try {
      const res = await authFetch(API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clearCompleted: true }) })
      if (!res.ok) throw new Error()
    } catch { fetchAll() }
  }

  function isOverdue(task) {
    if (!task.due_date || task.completed) return false
    const dp = task.due_date.includes('T') ? task.due_date.split('T')[0] : task.due_date
    const due = new Date(dp + 'T00:00:00')
    if (isNaN(due.getTime())) return false
    const today = new Date(); today.setHours(0, 0, 0, 0)
    return due < today
  }

  const base = catFilter === null ? tasks : tasks.filter(t => t.category_id === catFilter)
  const filtered = base.filter(t =>
    filter === 'active' ? !t.completed :
      filter === 'completed' ? t.completed :
        filter === 'overdue' ? isOverdue(t) : true
  )
  const counts = {
    all: base.length,
    active: base.filter(t => !t.completed).length,
    completed: base.filter(t => t.completed).length,
    overdue: base.filter(t => isOverdue(t)).length,
  }

  // Derive a readable title for the main panel header
  const viewLabel = catFilter !== null
    ? categories.find(c => c.id === catFilter)?.name ?? 'Category'
    : filter === 'all' ? 'All Tasks'
      : filter === 'active' ? 'Active'
        : filter === 'completed' ? 'Done'
          : 'Overdue'

  return (
    <div className="min-h-screen flex transition-colors dark:bg-gray-900 bg-gray-100">

      {/* ── Sidebar ── */}
      <Sidebar
        dark={dark} onToggleDark={() => setDark(d => !d)}
        filter={filter} setFilter={setFilter}
        catFilter={catFilter} setCatFilter={setCatFilter}
        counts={counts} categories={categories} tasks={tasks}
        onOpenCatMgr={() => setShowCatMgr(true)}
        isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)}
        user={user} onLogout={onLogout}
      />

      {/* ── Main ── */}
      <main className="flex-1 flex flex-col min-h-screen lg:pl-0">

        {/* Mobile top bar */}
        <div className="flex items-center gap-3 px-4 py-3 border-b lg:hidden dark:bg-gray-800 dark:border-gray-700 bg-white border-gray-200">
          <button onClick={() => setSidebarOpen(true)}
            className="w-8 h-8 rounded-lg flex items-center justify-center dark:text-gray-400 dark:hover:bg-gray-700 text-gray-500 hover:bg-gray-100 transition-colors">
            <MenuIcon />
          </button>
          <span className="text-sm font-semibold dark:text-white text-gray-900">{viewLabel}</span>
        </div>

        <div className="flex-1 px-4 py-8 lg:px-10 lg:py-10 max-w-2xl w-full mx-auto">

          {/* Desktop section heading */}
          <div className="hidden lg:flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-semibold dark:text-white text-gray-900">{viewLabel}</h2>
              <p className="text-sm dark:text-gray-500 text-gray-400 mt-0.5">
                {counts.all} task{counts.all !== 1 ? 's' : ''}{catFilter !== null ? '' : filter !== 'all' ? '' : ` · ${counts.active} remaining`}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-5 text-xs text-red-400 bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-center dark:bg-red-900/20 dark:border-red-900/40">
              {error}
            </div>
          )}

          <div className="border rounded-2xl overflow-hidden shadow-sm transition-colors dark:bg-gray-800 dark:border-gray-700 bg-white border-gray-200">
            <TaskInput onAdd={addTask} loading={loading} categories={categories} />
            <TaskList
              tasks={filtered} categories={categories}
              onToggle={toggleTask} onDelete={deleteTask} onEdit={editTask}
              onReorder={reorderTasks} onSetDueDate={setDueDate} onSetCategory={setCategory}
              loading={loading}
            />
            <Footer tasks={tasks} onClearCompleted={clearCompleted} />
          </div>

          <p className="text-center text-xs mt-4 dark:text-gray-700 text-gray-400">
            Hold & drag to reorder · Double-click to edit
          </p>
        </div>
      </main>

      {/* ── Manage Categories Modal ── */}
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
// ── Auth Screen ────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const body = mode === 'register'
        ? { name, email, password }
        : { email, password }
      const res = await fetch(`${AUTH_API}?action=${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Something went wrong')
      localStorage.setItem('stm_token', data.token)
      onAuth(data.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function switchMode() {
    setMode(m => m === 'login' ? 'register' : 'login')
    setError('')
    setName('')
    setEmail('')
    setPassword('')
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 transition-colors dark:bg-gray-900 bg-gray-50">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-8">
          <span className="inline-block text-xs font-medium tracking-widest uppercase mb-3
            dark:text-gray-500 dark:bg-gray-800 dark:border-gray-700
            text-gray-400 bg-white border border-gray-200 rounded-full px-3 py-1">
            Task Manager
          </span>
          <h1 className="text-2xl font-semibold tracking-tight dark:text-white text-gray-900">
            Smart Task Manager
          </h1>
          <p className="text-sm mt-1 dark:text-gray-500 text-gray-400">
            {mode === 'login' ? 'Sign in to your account' : 'Create a new account'}
          </p>
        </div>

        {/* Form card */}
        <div className="border rounded-2xl overflow-hidden shadow-sm dark:bg-gray-800 dark:border-gray-700 bg-white border-gray-200">
          <div className="p-6">
            {error && (
              <div className="mb-4 text-xs text-red-500 bg-red-50 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/40 border border-red-200 rounded-lg px-3 py-2.5 text-center">
                {error}
              </div>
            )}

            <div className="space-y-3">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium mb-1.5 dark:text-gray-400 text-gray-600">
                    Full name
                  </label>
                  <input
                    type="text"
                    placeholder="Jane Smith"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSubmit(e)}
                    className="w-full text-sm rounded-lg px-3 py-2.5 outline-none border transition-colors
                      dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400
                      bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1.5 dark:text-gray-400 text-gray-600">
                  Email address
                </label>
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSubmit(e)}
                  className="w-full text-sm rounded-lg px-3 py-2.5 outline-none border transition-colors
                    dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400
                    bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5 dark:text-gray-400 text-gray-600">
                  Password
                </label>
                <input
                  type="password"
                  placeholder={mode === 'register' ? 'At least 6 characters' : '••••••••'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSubmit(e)}
                  className="w-full text-sm rounded-lg px-3 py-2.5 outline-none border transition-colors
                    dark:bg-gray-700 dark:border-gray-600 dark:text-white dark:placeholder-gray-500 dark:focus:border-gray-400
                    bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-300 focus:border-gray-400"
                />
              </div>
            </div>

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full mt-5 text-sm font-medium rounded-lg px-4 py-2.5 transition-all active:scale-95 disabled:opacity-50
                dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200
                bg-gray-900 text-white hover:bg-gray-700"
            >
              {loading
                ? (mode === 'login' ? 'Signing in...' : 'Creating account...')
                : (mode === 'login' ? 'Sign in' : 'Create account')}
            </button>
          </div>

          {/* Switch mode footer */}
          <div className="px-6 py-4 border-t dark:border-gray-700 dark:bg-gray-800/50 bg-gray-50 border-gray-100 text-center">
            <span className="text-xs dark:text-gray-500 text-gray-400">
              {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
            </span>
            <button
              onClick={switchMode}
              className="ml-1.5 text-xs font-medium dark:text-gray-300 dark:hover:text-white text-gray-700 hover:text-gray-900 underline underline-offset-2 transition-colors"
            >
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Root App with Auth gate ────────────────────────────────────
export default function App() {
  const [user, setUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)

  // On mount: verify stored token
  useEffect(() => {
    const token = localStorage.getItem('stm_token')
    if (!token) { setAuthChecked(true); return }
    fetch(AUTH_API, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.user) setUser(data.user)
        else localStorage.removeItem('stm_token')
      })
      .catch(() => localStorage.removeItem('stm_token'))
      .finally(() => setAuthChecked(true))
  }, [])

  function handleAuth(userData) { setUser(userData) }

  function handleLogout() {
    localStorage.removeItem('stm_token')
    setUser(null)
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center dark:bg-gray-900 bg-gray-50">
        <div className="text-sm dark:text-gray-600 text-gray-300">Loading...</div>
      </div>
    )
  }

  if (!user) return <AuthScreen onAuth={handleAuth} />
  return <TaskApp user={user} onLogout={handleLogout} />
}