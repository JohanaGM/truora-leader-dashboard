import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  AppEvent, EventStatus, EventPriority,
  PRIORITY_COLOR, RECURRING_COLOR
} from '../models/event.model';
import { LeaderScheduleTask } from '../models/leader-schedule.model';
import { HolidayService } from './holiday.service';
import { SupabaseService } from './supabase.service';
import { toLocalDateStr } from '../utils/date';

export interface VirtualEvent {
  id: string;
  title: string;
  date: string;       // YYYY-MM-DD
  startTime: string;
  endTime: string;
  type: AppEvent['type'];
  status: EventStatus;
  priority: EventPriority;
  color: string;
  isRecurring: boolean;
  description?: string;
  /** True when this Truface was displaced from a holiday to this date */
  isRescheduled?: boolean;
  /** The original Mon/Wed/Fri (YYYY-MM-DD) that was a holiday, if displaced */
  originalDate?: string;
}

@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly STORAGE_KEY = 'truora_events_v2';
  private supabase: SupabaseClient;

  private eventsSignal = signal<AppEvent[]>(this.loadCache());
  readonly events = this.eventsSignal.asReadonly();

  private holidayService = new HolidayService();
  private supabaseService = inject(SupabaseService);

  /** Cache: "YYYY-M" → Truface schedule map */
  private trufaceCache = new Map<string, Map<string, { isRescheduled: boolean; originalDate?: string }>>();

  private getTrufaceSchedule(year: number, month: number) {
    const key = `${year}-${month}`;
    if (!this.trufaceCache.has(key)) {
      this.trufaceCache.set(key, this.holidayService.computeTrufaceSchedule(year, month));
    }
    return this.trufaceCache.get(key)!;
  }

  constructor() {
    this.supabase = this.supabaseService.client;
    this.syncFromSupabase();
  }

  // ── Cache (localStorage) ──────────────────────────────────────────────────

  private loadCache(): AppEvent[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private saveCache(events: AppEvent[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(events));
  }

  // ── Supabase sync ─────────────────────────────────────────────────────────

  private async currentUserId(): Promise<string | null> {
    const { data: { session } } = await this.supabase.auth.getSession();
    return session?.user?.id ?? null;
  }

  private async syncFromSupabase(): Promise<void> {
    const userId = await this.currentUserId();
    if (!userId) return;

    const { data, error } = await this.supabase
      .from('app_events')
      .select('*')
      .eq('leader_id', userId);

    if (error || !data) {
      console.error('[Eventos] Error al leer app_events:', error);
      return; // se conserva la copia local
    }

    let events: AppEvent[] = data.map((r: Record<string, unknown>) => ({
      id:          r['id'] as string,
      title:       r['title'] as string,
      date:        r['date'] as string,
      startTime:   r['start_time'] as string,
      endTime:     r['end_time'] as string,
      type:        r['type']     as AppEvent['type'],
      status:      r['status']   as EventStatus,
      priority:    r['priority'] as EventPriority,
      description: r['description'] as string | undefined ?? undefined,
    }));

    // Primera sincronización: sube los eventos que solo existen en este navegador
    // para que no se pierdan al reemplazar la copia local.
    const migratedKey = `truora_events_migrated_${userId}`;
    if (!localStorage.getItem(migratedKey)) {
      const remoteIds = new Set(events.map(e => e.id));
      const onlyLocal = this.eventsSignal().filter(e => !remoteIds.has(e.id));
      if (onlyLocal.length) {
        const { error: uploadError } = await this.supabase
          .from('app_events')
          .upsert(onlyLocal.map(e => this.toRow(e, userId)));
        if (uploadError) {
          console.error('[Eventos] Error al subir los eventos locales:', uploadError);
          return;
        }
        events = [...events, ...onlyLocal];
      }
      localStorage.setItem(migratedKey, 'true');
    }

    this.eventsSignal.set(events);
    this.saveCache(events);
  }

  private toRow(ev: AppEvent, userId: string) {
    return {
      id:          ev.id,
      leader_id:   userId,
      title:       ev.title,
      date:        ev.date,
      start_time:  ev.startTime,
      end_time:    ev.endTime,
      type:        ev.type,
      status:      ev.status,
      priority:    ev.priority,
      description: ev.description ?? null,
    };
  }

  private async pushToSupabase(ev: AppEvent): Promise<void> {
    const userId = await this.currentUserId();
    if (!userId) return;
    const { error } = await this.supabase.from('app_events').upsert(this.toRow(ev, userId));
    if (error) console.error('[Eventos] Error al guardar:', error);
  }

  private async deleteFromSupabase(id: string): Promise<void> {
    const userId = await this.currentUserId();
    if (!userId) return;
    // La consulta de Supabase solo se envía al usar await.
    const { error } = await this.supabase.from('app_events').delete().eq('id', id).eq('leader_id', userId);
    if (error) console.error('[Eventos] Error al eliminar:', error);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private generateId(): string {
    return `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  toDateStr(d: Date): string {
    return toLocalDateStr(d);
  }

  isHoliday(date: Date): boolean {
    return this.holidayService.isHoliday(date);
  }

  colorFor(ev: AppEvent | VirtualEvent): string {
    if (ev.type === 'truface') return RECURRING_COLOR.truface;
    if (ev.type === 'tips')    return RECURRING_COLOR.tips;
    return PRIORITY_COLOR[ev.priority];
  }

  // ── CRUD ──────────────────────────────────────────────────────────────────

  addEvent(data: Omit<AppEvent, 'id'>): AppEvent {
    // Support recurring override keys passed via cast (e.g. truface_2026-04-21)
    const overrideId = (data as AppEvent).id;
    const ev: AppEvent = { ...data, id: overrideId || this.generateId() };
    const updated = [...this.eventsSignal(), ev];
    this.eventsSignal.set(updated);
    this.saveCache(updated);
    this.pushToSupabase(ev);
    return ev;
  }

  updateEvent(id: string, patch: Partial<AppEvent>): void {
    const updated = this.eventsSignal().map(e =>
      e.id === id ? { ...e, ...patch } : e
    );
    this.eventsSignal.set(updated);
    this.saveCache(updated);
    const ev = updated.find(e => e.id === id);
    if (ev) this.pushToSupabase(ev);
  }

  deleteEvent(id: string): void {
    const updated = this.eventsSignal().filter(e => e.id !== id);
    this.eventsSignal.set(updated);
    this.saveCache(updated);
    void this.deleteFromSupabase(id);
  }

  updateRecurringStatus(recurringId: string, date: string, status: EventStatus): void {
    const key = `${recurringId}_${date}`;
    const existing = this.eventsSignal().find(e => e.id === key);
    if (existing) {
      this.updateEvent(key, { status });
    } else {
      const [type, time] = recurringId === 'truface'
        ? ['truface' as const, '08:00']
        : ['tips'    as const, '14:00'];
      const title = type === 'truface' ? 'Truface' : 'Generar Tips';
      this.addEvent({
        id: key,
        title,
        date,
        startTime: time,
        endTime:   time,
        type,
        status,
        priority: 'medium',
      } as Omit<AppEvent, 'id'>);
    }
  }

  // ── Recurring generation ──────────────────────────────────────────────────

  getRecurringForDate(date: Date): VirtualEvent[] {
    const dateStr = this.toDateStr(date);
    const result: VirtualEvent[] = [];

    // ── Truface (holiday-aware schedule) ──────────────────────────────────
    const schedule = this.getTrufaceSchedule(date.getFullYear(), date.getMonth());
    const trufaceEntry = schedule.get(dateStr);
    if (trufaceEntry) {
      const override = this.eventsSignal().find(e => e.id === `truface_${dateStr}`);
      result.push({
        id:           `truface_${dateStr}`,
        title:        'Truface',
        date:         dateStr,
        startTime:    '08:00',
        endTime:      '08:00',
        type:         'truface',
        status:       override?.status ?? 'pending',
        priority:     'medium',
        color:        RECURRING_COLOR.truface,
        isRecurring:  true,
        isRescheduled: trufaceEntry.isRescheduled,
        originalDate:  trufaceEntry.originalDate,
      });
    }

    // ── Tips (Thursdays, no holiday displacement) ─────────────────────────
    if (date.getDay() === 4) {
      const override = this.eventsSignal().find(e => e.id === `tips_${dateStr}`);
      result.push({
        id:          `tips_${dateStr}`,
        title:       'Generar Tips',
        date:        dateStr,
        startTime:   '14:00',
        endTime:     '14:00',
        type:        'tips',
        status:      override?.status ?? 'pending',
        priority:    'medium',
        color:       RECURRING_COLOR.tips,
        isRecurring: true,
      });
    }

    return result;
  }

  getManualForDate(date: Date): VirtualEvent[] {
    const dateStr = this.toDateStr(date);
    return this.eventsSignal()
      .filter(e => e.date === dateStr && e.type === 'manual')
      .map(e => ({ ...e, color: PRIORITY_COLOR[e.priority], isRecurring: false }));
  }

  getAllForDate(date: Date): VirtualEvent[] {
    return [...this.getRecurringForDate(date), ...this.getManualForDate(date)];
  }

  /** Convert weekly schedule rows into the same reactive event shape used by the UI. */
  getScheduledForDate(tasks: LeaderScheduleTask[], date: Date): VirtualEvent[] {
    const dateStr = this.toDateStr(date);
    const events = tasks
      .filter(task => task.fecha === dateStr)
      .map(task => {
        const type = /\b(tip|tips|tl)\b/i.test(task.tarea) ? 'tips' : 'truface';
        const override = this.eventsSignal().find(event => event.id === `${type}_${dateStr}`);
        const startTime = type === 'tips' ? '14:00' : '08:00';
        return {
          id: `${type}_${dateStr}`,
          title: task.tarea,
          date: dateStr,
          startTime,
          endTime: startTime,
          type,
          status: override?.status ?? task.status ?? 'pending',
          priority: 'medium',
          color: RECURRING_COLOR[type],
          isRecurring: true,
        } as VirtualEvent;
      });
    // Una fila repetida en la tabla no debe mostrar la tarea dos veces.
    return [...new Map(events.map(event => [event.id, event])).values()];
  }

  // ── Week helpers ──────────────────────────────────────────────────────────

  getWeekBounds(ref = new Date()): { start: Date; end: Date } {
    const d   = new Date(ref);
    const day = d.getDay();

    if (day === 0 || day === 6) {
      const daysToMonday = day === 0 ? 1 : 2;
      const start = new Date(d);
      start.setDate(d.getDate() + daysToMonday);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }

    const dow   = (day + 6) % 7;
    const start = new Date(d); start.setDate(d.getDate() - dow); start.setHours(0, 0, 0, 0);
    const end   = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23, 59, 59, 999);
    return { start, end };
  }

  getEventsForWeek(ref = new Date()): VirtualEvent[] {
    const { start, end } = this.getWeekBounds(ref);
    const days: VirtualEvent[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      days.push(...this.getAllForDate(new Date(d)));
    }
    return days.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }

  // ── Computed stats ────────────────────────────────────────────────────────

  readonly weekStats = computed(() => {
    this.eventsSignal();
    const week = this.getEventsForWeek();
    return {
      pending:    week.filter(e => e.status === 'pending').length,
      inProgress: week.filter(e => e.status === 'in-progress').length,
      completed:  week.filter(e => e.status === 'completed').length,
    };
  });
}
