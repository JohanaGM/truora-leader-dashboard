import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { analystLabel, handleFromName } from '../constants/analysts';
import { AppEvent, EventStatus } from '../models/event.model';
import { toLocalDateStr } from '../utils/date';
import { accIdAssignees, isAccIdEventTitle } from '../utils/promigas';
import { AuthService } from './auth.service';
import { EventService } from './event.service';
import { SupabaseService } from './supabase.service';

/** Meses hacia atrás en los que se buscan asignaciones. */
const HISTORY_MONTHS = 3;

/** Una tarea "Descarga y asignación de ACC ID", venga de un aviso o de un evento creado a mano. */
export interface AccIdTask {
  key: string;                // id del aviso en telegram_history, o id del evento
  source: 'aviso' | 'evento';
  date: string;               // YYYY-MM-DD (hora local)
  time: string;               // HH:mm
  analyst: string;            // mención del analista (o su correo si no se reconoce)
  analystName: string;
  assignedBy: string | null;  // solo en las que vienen de un aviso
  message: string;
  status: EventStatus;
  notifiedAt: string | null;
}

export interface AccIdNotice {
  text: string;
  leaderName: string;
  leaderHandle: string;
}

interface Assignment {
  key: string;
  date: string;
  time: string;
  assignedBy: string;
  message: string;
}

interface Progress {
  status: EventStatus;
  notifiedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class PromigasService {
  private supabaseService = inject(SupabaseService);
  private authService = inject(AuthService);
  private eventService = inject(EventService);
  private http = inject(HttpClient);

  readonly error = signal<string | null>(null);

  private readonly owner = signal<{ analyst: string; name: string } | null>(null);
  private readonly assignments = signal<Assignment[]>([]);
  private readonly progress = signal(new Map<string, Progress>());
  private lastRequest = 0;

  /** Tareas de los avisos y de los eventos del cronograma, sin repetir las del mismo día. */
  readonly tasks = computed((): AccIdTask[] => {
    const owner = this.owner();
    if (!owner) return [];
    const progress = this.progress();
    const manual = this.eventService.events()
      .filter(e => e.type === 'manual' && isAccIdEventTitle(e.title));

    const fromNotices = this.assignments().map((a): AccIdTask => {
      // Si ese día también se creó el evento a mano, es la misma tarea.
      const sameDay = manual.find(e => e.date === a.date);
      const saved = progress.get(a.key);
      return {
        ...a,
        source: 'aviso',
        analyst: owner.analyst,
        analystName: owner.name,
        status: saved?.status ?? sameDay?.status ?? 'pending',
        notifiedAt: saved?.notifiedAt ?? (sameDay ? progress.get(sameDay.id)?.notifiedAt : null) ?? null
      };
    });

    const noticeDates = new Set(fromNotices.map(t => t.date));
    const fromEvents = manual
      .filter(e => !noticeDates.has(e.date))
      .map((e: AppEvent): AccIdTask => ({
        key: e.id,
        source: 'evento',
        date: e.date,
        time: e.startTime,
        analyst: owner.analyst,
        analystName: owner.name,
        assignedBy: null,
        message: e.description ?? '',
        status: e.status,
        notifiedAt: progress.get(e.id)?.notifiedAt ?? null
      }));

    return [...fromNotices, ...fromEvents].sort((a, b) => b.date.localeCompare(a.date));
  });

  constructor() {
    this.authService.currentLeader$
      .pipe(map(leader => leader?.email ?? ''), distinctUntilChanged())
      .subscribe(() => void this.load());
  }

  /** Un evento manual de ACC ID queda cubierto por el aviso del mismo día. */
  isCoveredByNotice(eventDate: string, title: string): boolean {
    return isAccIdEventTitle(title) && this.assignments().some(a => a.date === eventDate);
  }

  async load(): Promise<void> {
    const request = ++this.lastRequest;
    const leader = this.authService.getCurrentLeader();
    if (!leader) {
      this.owner.set(null);
      this.assignments.set([]);
      this.progress.set(new Map());
      this.error.set(null);
      return;
    }

    const handle = handleFromName(leader.full_name);
    const analyst = handle ?? leader.email.trim().toLowerCase();
    this.owner.set({ analyst, name: handle ? analystLabel(handle) : leader.full_name });

    const since = new Date();
    since.setMonth(since.getMonth() - HISTORY_MONTHS);

    const [history, progress] = await Promise.all([
      this.supabaseService.client
        .from('telegram_history')
        .select('id, send_at, sender_name, message, recipients')
        .eq('origin', 'announcement')
        .eq('status', 'success')
        .or('message.ilike.*acc*id*,message.ilike.*promigas*')
        .gte('send_at', since.toISOString())
        .lte('send_at', new Date().toISOString()) // los avisos programados llegan al enviarse
        .order('send_at', { ascending: false }),
      this.supabaseService.client
        .from('promigas_tareas')
        .select('history_id, status, notified_at')
        .eq('analyst', analyst)
    ]);

    if (request !== this.lastRequest) return;

    if (progress.error) console.error('[ACC ID] Error al leer el avance:', progress.error);
    else this.progress.set(new Map((progress.data ?? []).map(r =>
      [String(r.history_id), { status: r.status as EventStatus, notifiedAt: r.notified_at }])));

    if (history.error) {
      console.error('[ACC ID] Error al leer los avisos:', history.error);
      this.error.set('No fue posible cargar las asignaciones de ACC ID.');
      this.assignments.set([]);
      return;
    }
    this.error.set(progress.error ? this.saveErrorMessage(progress.error.code) : null);

    this.assignments.set(!handle ? [] : (history.data ?? [])
      .filter(row => accIdAssignees(row.message, row.recipients ?? []).includes(handle))
      .map(row => {
        const sent = new Date(row.send_at);
        return {
          key: String(row.id),
          date: toLocalDateStr(sent),
          time: sent.toTimeString().slice(0, 5),
          assignedBy: analystLabel(row.sender_name),
          message: row.message
        };
      }));
  }

  async setStatus(key: string, status: EventStatus): Promise<void> {
    const task = this.tasks().find(t => t.key === key);
    if (!task) return;

    if (task.source === 'evento') {
      this.eventService.updateEvent(key, { status });
      return;
    }
    const previous = this.progress().get(key);
    this.setProgress(key, { status, notifiedAt: task.notifiedAt });
    if (!(await this.save(task, { status }))) {
      this.setProgress(key, previous ?? { status: task.status, notifiedAt: task.notifiedAt });
    }
  }

  /** Mensaje para avisar al líder de turno de hoy. Devuelve null y explica en `error` si no se puede. */
  async buildNotice(task: AccIdTask): Promise<AccIdNotice | null> {
    this.error.set(null);
    const { data, error } = await this.supabaseService.turnosClient
      .rpc('lider_de_turno', { p_fecha: toLocalDateStr(new Date()) });

    if (error) {
      console.error('[ACC ID] Error al consultar el líder de turno:', error);
      this.error.set(error.code === 'PGRST202'
        ? 'Falta ejecutar chat_ai_tips_festivos_2027_y_lider.sql en el proyecto Chat AI tips.'
        : 'No fue posible consultar el líder de turno.');
      return null;
    }
    const leader = (data as { lider: string; id_telegram: string | null }[] | null)?.[0];
    if (!leader) {
      this.error.set('No hay un líder programado para esta semana. Crea primero sus turnos en calendario_turnos.');
      return null;
    }

    const leaderHandle = leader.id_telegram?.trim() || leader.lider;
    return {
      leaderName: leader.lider,
      leaderHandle,
      text: `${leaderHandle}, ya quedó la revisión de la data de ACC ID ✅\n` +
        `Revisión realizada por: ${task.analystName}.`
    };
  }

  /** Envía el aviso al grupo mediante n8n y lo marca como enviado. */
  async sendNotice(task: AccIdTask, notice: AccIdNotice): Promise<boolean> {
    this.error.set(null);

    // Evita repetir el mensaje si ya se envió desde otra pestaña o equipo.
    const { data: current, error: readError } = await this.supabaseService.client
      .from('promigas_tareas')
      .select('notified_at')
      .eq('history_id', task.key)
      .eq('analyst', task.analyst)
      .maybeSingle();
    if (readError) {
      this.error.set(this.saveErrorMessage(readError.code));
      return false;
    }
    if (current?.notified_at) {
      this.setProgress(task.key, { status: 'completed', notifiedAt: current.notified_at });
      return true;
    }

    try {
      await firstValueFrom(this.http.post(environment.n8nPromigasListoUrl, {
        mensaje: notice.text,
        analista: task.analystName,
        analista_telegram: task.analyst,
        lider: notice.leaderName,
        lider_telegram: notice.leaderHandle,
        fecha_asignacion: task.date
      }, { responseType: 'text' }));
    } catch (e) {
      console.error('[ACC ID] Error al enviar a n8n:', e);
      this.error.set('No se pudo enviar al grupo. Revisa que el flujo "promigas-listo" esté activo en n8n.');
      return false;
    }

    const notifiedAt = new Date().toISOString();
    this.setProgress(task.key, { status: 'completed', notifiedAt });
    if (!(await this.save(task, { status: 'completed', notified_at: notifiedAt }))) {
      this.error.set('El mensaje sí se envió, pero no se pudo guardar. No lo envíes de nuevo.');
    }
    return true;
  }

  private async save(task: AccIdTask, changes: { status: EventStatus; notified_at?: string }): Promise<boolean> {
    const email = this.authService.getCurrentUser()?.email ?? null;
    const { error } = await this.supabaseService.client.from('promigas_tareas').upsert({
      history_id: task.key,
      analyst: task.analyst,
      updated_by: email,
      updated_at: new Date().toISOString(),
      ...changes
    });
    if (error) {
      console.error('[ACC ID] Error al guardar:', error);
      this.error.set(this.saveErrorMessage(error.code));
      return false;
    }
    return true;
  }

  private saveErrorMessage(code?: string): string {
    // 22P02: la columna history_id todavía es numérica y no admite eventos.
    return code === 'PGRST205' || code === '22P02'
      ? 'Vuelve a ejecutar promigas_tareas.sql en el proyecto del dashboard.'
      : 'No fue posible guardar el avance de ACC ID.';
  }

  private setProgress(key: string, value: Progress): void {
    this.progress.update(current => new Map(current).set(key, value));
  }
}
