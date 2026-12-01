import { Injectable, signal } from '@angular/core';

/** Total de "Tips Generados": siempre es la cantidad de tips de la biblioteca de Drive. */
@Injectable({ providedIn: 'root' })
export class TipsCounterService {
  private readonly STORAGE_KEY = 'truora_tips_count';

  /** null mientras no se haya podido consultar la biblioteca ni una sola vez. */
  readonly tipsCount = signal<number | null>(this.loadCount());

  private loadCount(): number | null {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? parseInt(raw, 10) : null;
  }

  /** Actualiza el total y lo guarda para mostrarlo al instante la próxima vez. */
  set(total: number): void {
    this.tipsCount.set(total);
    localStorage.setItem(this.STORAGE_KEY, String(total));
  }
}
