import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  /** Proyecto del dashboard: inicio de sesión, historial y eventos. */
  readonly client: SupabaseClient = createClient(
    environment.supabase.url,
    environment.supabase.key
  );

  /** Proyecto "Chat AI tips": cronograma de turnos. Sin sesión, solo la clave pública. */
  readonly turnosClient: SupabaseClient = createClient(
    environment.supabaseTurnos.url,
    environment.supabaseTurnos.key,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'truora-turnos'
      }
    }
  );
}
