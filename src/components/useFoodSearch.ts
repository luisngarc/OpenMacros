import { useEffect, useRef, useState } from 'react'
import { db } from '../db/client'
import type { Food, FoodFilter } from '../domain/types'

export function useFoodSearch(query: string, filter: FoodFilter, version: number) {
  const [rows, setRows] = useState<Food[]>([])
  const [more, setMore] = useState(false)
  const [error, setError] = useState(false)
  const [revision, refresh] = useState(0)
  const generation = useRef(0)
  const loadingMore = useRef(false)
  const pending = useRef(new Set<string>())
  useEffect(() => {
    const current = ++generation.current
    loadingMore.current = false
    setMore(false)
    const timer = setTimeout(async () => {
      try {
        const page = await db.search(query, filter, 0, 51)
        if (generation.current !== current) return
        setRows(page.slice(0, 50))
        setMore(page.length > 50)
        setError(false)
      } catch {
        if (generation.current === current) setError(true)
      }
    }, 80)
    return () => {
      generation.current++
      clearTimeout(timer)
    }
  }, [query, filter, version, revision])
  async function loadMore() {
    if (!more || loadingMore.current) return
    const current = generation.current
    loadingMore.current = true
    try {
      const page = await db.search(query, filter, rows.length, 51)
      if (current !== generation.current) return
      setRows((list) => [...list, ...page.slice(0, 50)])
      setMore(page.length > 50)
      setError(false)
    } catch {
      if (current === generation.current) setError(true)
    } finally {
      if (current === generation.current) loadingMore.current = false
    }
  }

  async function favorite(food: Food) {
    if (pending.current.has(food.id)) return
    pending.current.add(food.id)
    const next = Number(!food.is_favorite)
    const update = (value: number) =>
      setRows((list) => list.map((row) => (row.id === food.id ? { ...row, is_favorite: value } : row)))
    update(next)
    try {
      await db.favorite(food.id, Boolean(next))
    } catch (error) {
      update(food.is_favorite)
      throw error
    } finally {
      pending.current.delete(food.id)
      refresh((n) => n + 1)
    }
  }
  return { rows, more, loadMore, favorite, error }
}
