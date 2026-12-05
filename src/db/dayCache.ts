import { db } from './client'
import type { Day } from '../domain/types'

export class DayCache {
  private days = new Map<string, Day>()
  private requests = new Map<string, Promise<Day>>()
  clear() {
    this.days.clear()
    this.requests.clear()
  }
  read(date: string): Promise<Day> {
    const cached = this.days.get(date)
    if (cached) {
      this.days.delete(date)
      this.days.set(date, cached)
      return Promise.resolve(cached)
    }
    const pending = this.requests.get(date)
    if (pending) return pending
    const request = db
      .day(date)
      .then((day) => {
        if (this.requests.get(date) === request) {
          this.days.set(date, day)
          if (this.days.size > 7) this.days.delete(this.days.keys().next().value!)
        }
        return day
      })
      .finally(() => {
        if (this.requests.get(date) === request) this.requests.delete(date)
      })
    this.requests.set(date, request)
    return request
  }
}
