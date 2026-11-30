import { Component, computed, inject, signal } from '@angular/core';
import { EventStatus } from '../../../core/models/event.model';
import { AccIdTask, PromigasService } from '../../../core/services/promigas.service';
import { toLocalDateStr } from '../../../core/utils/date';
import { ACC_ID_TITLE } from '../../../core/utils/promigas';

/** Días que una tarea ya avisada sigue visible en la lista. */
const SENT_VISIBLE_DAYS = 7;
/** Antigüedad máxima de los eventos creados a mano que se listan. */
const EVENT_VISIBLE_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-promigas-card',
  standalone: true,
  templateUrl: './promigas-card.component.html',
  styleUrl: './promigas-card.component.scss'
})
export class PromigasCardComponent {
  private promigas = inject(PromigasService);

  readonly title = ACC_ID_TITLE;
  readonly error = this.promigas.error;
  readonly sendingKey = signal<string | null>(null);

  /** Pendientes de avisar (hasta hoy), más las avisadas recientemente. */
  readonly tasks = computed(() => {
    const now = Date.now();
    const today = toLocalDateStr(new Date(now));
    const oldest = toLocalDateStr(new Date(now - EVENT_VISIBLE_DAYS * DAY_MS));
    return this.promigas.tasks().filter(task => {
      if (task.date > today || (task.source === 'evento' && task.date < oldest)) return false;
      return !task.notifiedAt || now - new Date(task.notifiedAt).getTime() < SENT_VISIBLE_DAYS * DAY_MS;
    });
  });

  setStatus(task: AccIdTask, status: string): void {
    void this.promigas.setStatus(task.key, status as EventStatus);
  }

  async send(task: AccIdTask): Promise<void> {
    if (this.sendingKey()) return;
    this.sendingKey.set(task.key);
    try {
      const notice = await this.promigas.buildNotice(task);
      if (notice && confirm(`Se enviará este mensaje al grupo de Telegram:\n\n${notice.text}\n\n¿Enviar?`)) {
        await this.promigas.sendNotice(task, notice);
      }
    } finally {
      this.sendingKey.set(null);
    }
  }
}
