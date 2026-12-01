import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services';
import { EventService, VirtualEvent } from '../../core/services/event.service';
import { LeaderScheduleService } from '../../core/services/leader-schedule.service';
import { ACC_ID_DOWNLOAD_TITLE } from '../../core/utils/promigas';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit {
  authService     = inject(AuthService);
  eventService    = inject(EventService);
  scheduleService = inject(LeaderScheduleService);
  private router  = inject(Router);

  currentLeader$ = this.authService.currentLeader$;
  currentDate    = new Date();
  readonly accIdTitle = ACC_ID_DOWNLOAD_TITLE;

  // ── Notification popover ────────────────────────────────────────────────
  notifOpen = signal(false);

  /** Agenda pendiente de la semana (Lun–Dom), de la más antigua a la más nueva. */
  private weekPending = computed((): VirtualEvent[] =>
    this.scheduleService.agendaForWeek().filter(ev => ev.status === 'pending'));

  /** Eventos manuales pendientes */
  pendingTasks = computed(() => this.weekPending().filter(ev => !ev.isRecurring));

  /** Turnos del cronograma pendientes del líder logueado */
  scheduledTasks = computed(() => this.weekPending().filter(ev => ev.isRecurring));

  /** Total badge: tareas de eventos pendientes + tareas de cronograma */
  pendingCount = computed(() =>
    this.pendingTasks().length + this.scheduledTasks().length
  );

  /** True cuando hay tareas urgentes de eventos O hay tareas de cronograma hoy */
  hasUrgent = computed(() => {
    const todayStr = this.eventService.toDateStr(new Date());
    const urgentEvent = this.pendingTasks().some(e => e.date <= todayStr);
    const urgentSchedule = this.scheduledTasks().some(t => t.date <= todayStr);
    return urgentEvent || urgentSchedule;
  });

  ngOnInit(): void {
    this.scheduleService.refresh();
  }

  toggleNotif() { this.notifOpen.update(v => !v); }
  closeNotif()  { this.notifOpen.set(false); }

  goToTasks() {
    this.notifOpen.set(false);
    this.router.navigate(['/schedule']);
  }

  goToSettings() { this.router.navigate(['/configuracion']); }

  // ── Greeting & misc ─────────────────────────────────────────────────────
  get greeting(): string {
    const hour = this.currentDate.getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 18) return 'Buenas tardes';
    return 'Buenas noches';
  }

  async onLogout(): Promise<void> {
    await this.authService.logout();
  }
}
