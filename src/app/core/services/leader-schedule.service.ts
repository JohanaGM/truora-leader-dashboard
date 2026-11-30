import { Injectable, computed, inject, signal } from '@angular/core';
import { distinctUntilChanged, map } from 'rxjs';
import { AuthService } from './auth.service';
import { EventService, VirtualEvent } from './event.service';
import { SupabaseService } from './supabase.service';
import { PromigasService } from './promigas.service';
import { LeaderScheduleTask } from '../models/leader-schedule.model';
import { EventStatus } from '../models/event.model';
import { ACC_ID_COLOR, ACC_ID_TITLE, isAccIdEventTitle } from '../utils/promigas';

@Injectable({ providedIn: 'root' })
export class LeaderScheduleService {
  private supabase     = inject(SupabaseService).turnosClient;
  private authService  = inject(AuthService);
  private eventService = inject(EventService);
  private promigas     = inject(PromigasService);

  /** Turnos del líder logueado, leídos de la tabla calendario_turnos (proyecto Chat AI tips) */
  readonly tasks     = signal<LeaderScheduleTask[]>([]);
  readonly isLoading = signal(false);
  readonly loadError = signal<string | null>(null);

  private lastRequest = 0;

  constructor() {
    // El líder se carga después de la sesión: se vuelve a consultar cuando esté disponible.
    this.authService.currentLeader$
      .pipe(map(leader => leader?.email ?? ''), distinctUntilChanged())
      .subscribe(() => void this.loadTasks());
  }

  async loadTasks(): Promise<void> {
    const request = ++this.lastRequest;
    const email = this.authService.getCurrentLeader()?.email?.trim().toLowerCase();
    if (!email) {
      this.tasks.set([]);
      this.loadError.set(null);
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    // La función devuelve solo los turnos de este correo (ver supabase/turnos_del_lider.sql).
    const { data, error } = await this.supabase.rpc('turnos_del_lider', { p_correo: email });

    if (request !== this.lastRequest) return; // llegó una consulta más reciente

    if (error) {
      console.error('[Cronograma] Error al leer los turnos:', error);
      this.loadError.set(error.code === 'PGRST202'
        ? 'Falta ejecutar el script turnos_del_lider.sql en el proyecto Chat AI tips de Supabase.'
        : 'No fue posible cargar el cronograma de turnos.');
      this.tasks.set([]);
    } else {
      this.loadError.set(null);
      this.tasks.set((data ?? []) as LeaderScheduleTask[]);
    }
    this.isLoading.set(false);
  }

  /** Vuelve a consultar los turnos y las asignaciones de ACC ID. */
  refresh(): void {
    void this.loadTasks();
    void this.promigas.load();
  }

  /** Turnos del cronograma + asignaciones de ACC ID + eventos manuales de un día. */
  agendaForDate(date: Date): VirtualEvent[] {
    const manual = this.eventService.getManualForDate(date)
      .filter(e => !this.promigas.isCoveredByNotice(e.date, e.title))
      .map(e => isAccIdEventTitle(e.title) ? { ...e, title: ACC_ID_TITLE, color: ACC_ID_COLOR } : e);
    return [
      ...this.eventService.getScheduledForDate(this.tasks(), date),
      ...this.assignedAccIdForDate(this.eventService.toDateStr(date)),
      ...manual,
    ];
  }

  /** Cambia el estado de cualquier elemento de la agenda. */
  updateStatus(ev: VirtualEvent, status: EventStatus): void {
    if (ev.type === 'promigas') {
      void this.promigas.setStatus(ev.id.replace('promigas_', ''), status);
    } else if (ev.isRecurring) {
      this.eventService.updateRecurringStatus(ev.type as 'truface' | 'tips', ev.date, status);
    } else {
      this.eventService.updateEvent(ev.id, { status });
    }
  }

  private assignedAccIdForDate(date: string): VirtualEvent[] {
    return this.promigas.tasks()
      .filter(task => task.source === 'aviso' && task.date === date)
      .map(task => ({
        id: `promigas_${task.key}`,
        title: ACC_ID_TITLE,
        date,
        startTime: task.time,
        endTime: task.time,
        type: 'promigas',
        status: task.status,
        priority: 'medium',
        color: ACC_ID_COLOR,
        isRecurring: true, // generada automáticamente: no se edita ni se elimina
        description: `Asignada por ${task.assignedBy}`,
      }));
  }

  /** Agenda de la semana (en fin de semana muestra la siguiente), ordenada por fecha y hora. */
  agendaForWeek(): VirtualEvent[] {
    const { start, end } = this.eventService.getWeekBounds();
    const events: VirtualEvent[] = [];
    for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      events.push(...this.agendaForDate(new Date(date)));
    }
    return events.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }

  /** Cantidad de turnos asignados en la semana actual */
  readonly weekTaskCount = computed(() =>
    this.agendaForWeek().filter(e => e.type === 'truface' || e.type === 'tips').length);
}
