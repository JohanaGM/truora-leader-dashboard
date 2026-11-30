export interface LeaderScheduleTask {
  fecha: string;        // 'YYYY-MM-DD'
  tarea: string;        // 'Truface' | 'Generar Tip' | 'Generar TL'
  status?: 'pending' | 'in-progress' | 'completed';
}
