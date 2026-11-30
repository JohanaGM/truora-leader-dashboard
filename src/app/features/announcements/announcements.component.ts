import { Component, computed, inject, signal, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { TelegramHistoryService } from '../../core/services/telegram-history.service';
import { MessageTemplateComponent } from '../message-template/message-template.component';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg'];
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'webm'];
const MAX_IMAGE_SIZE_MB = 5;
const MAX_VIDEO_SIZE_MB = 20;

export interface Enlace {
  texto: string;
  url: string;
}

@Component({
  selector: 'app-announcements',
  standalone: true,
  imports: [CommonModule, FormsModule, MessageTemplateComponent],
  templateUrl: './announcements.component.html',
  styleUrl: './announcements.component.scss'
})
export class AnnouncementsComponent {
  @ViewChild('reminderTextarea') reminderTextarea!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;
  @ViewChild(MessageTemplateComponent) messageTemplate!: MessageTemplateComponent;

  private http = inject(HttpClient);
  private history = inject(TelegramHistoryService);

  reminder = signal('');
  isSending = signal(false);
  showSuccess = signal(false);
  errorMessage = signal<string | null>(null);
  enlaces = signal<Enlace[]>([{ texto: '', url: '' }]);
  scheduledAt = signal('');

  // ── Media upload state ────────────────────────────────────────────────────
  selectedFile = signal<File | null>(null);
  previewUrl = signal<string | null>(null);
  isDragOver = signal(false);
  fileError = signal<string | null>(null);
  isVideo = computed(() => {
    const file = this.selectedFile();
    return !!file && this.getMediaKind(file) === 'video';
  });

  /** Contacto global Truora — separado visualmente de los analistas del equipo */
  truoraContacts = [
    { name: '@hmarquez', label: 'Hugo Márquez · Truora'},
    { name: '@ValGutierrezz', label: 'Valeria Gutierrez · Truora' }
  ];

  get canSend(): boolean {
    return (this.reminder().trim().length > 0 || this.selectedFile() !== null)
      && this.isScheduledAtValid
      && !this.isSending()
      // El formulario se limpia 2 s después del envío: evita reenviar mientras tanto.
      && !this.showSuccess();
  }

  get minScheduledAt(): string {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 16);
  }

  get isScheduledAtValid(): boolean {
    const value = this.scheduledAt().trim();
    return !value || new Date(value).getTime() > Date.now();
  }

  onScheduledAtChange(value: string): void {
    this.scheduledAt.set(value);
    this.errorMessage.set(null);
  }

  private get sendAtIso(): string {
    const value = this.scheduledAt().trim();
    return value ? new Date(value).toISOString() : new Date().toISOString();
  }

  // ── Enlaces ──────────────────────────────────────────────────────────────────────

  agregarEnlace(): void {
    this.enlaces.update(list => [...list, { texto: '', url: '' }]);
  }

  eliminarEnlace(index: number): void {
    const list = this.enlaces();
    if (list.length === 1) {
      this.enlaces.set([{ texto: '', url: '' }]);
      return;
    }
    this.enlaces.set(list.filter((_, i) => i !== index));
  }

  actualizarEnlace(index: number, campo: keyof Enlace, valor: string): void {
    this.enlaces.update(list =>
      list.map((enlace, i) => (i === index ? { ...enlace, [campo]: valor } : enlace))
    );
  }

  puedeEliminarEnlace(index: number): boolean {
    const enlace = this.enlaces()[index];
    return this.enlaces().length > 1 || !!enlace.texto.trim() || !!enlace.url.trim();
  }

  private get enlacesValidos(): Enlace[] {
    return this.enlaces()
      .map(({ texto, url }) => ({ texto: texto.trim(), url: url.trim() }))
      .filter(enlace => enlace.url.length > 0)
      .map(enlace => ({ texto: enlace.texto || enlace.url, url: enlace.url }));
  }

  // Brackets in the text or parentheses in the URL would break Telegram's Markdown link syntax.
  private buildEnlacesMarkdown(enlaces: Enlace[]): string {
    return enlaces
      .map(({ texto, url }) => `[${texto.replace(/[[\]]/g, '')}](${url.replace(/\)/g, '%29')})`)
      .join('\n');
  }

  // ── Derived state from MessageTemplateComponent ───────────────────────────

  private get activeAnalistas(): string[] {
    return this.messageTemplate?.selectedUsers ?? [];
  }

  private get activeTags(): string[] {
    const key = this.messageTemplate?.activeTemplate;
    if (!key) return [];
    const label = this.messageTemplate.templates.find(t => t.key === key)?.label;
    return label ? [label] : [];
  }

  // ── Textarea handlers ─────────────────────────────────────────────────────

  onTextareaInput(value: string) {
    this.reminder.set(value);
    this.messageTemplate?.clearActiveTemplate();
  }

  onMessageSelected(message: string) {
    this.reminder.set(message);
  }

  onMentionAction(event: { name: string; checked: boolean }) {
    const textarea = this.reminderTextarea.nativeElement;
    if (event.checked) {
      const start = textarea.selectionStart;
      const end   = textarea.selectionEnd;
      const text  = this.reminder();
      const mention = event.name + ' ';
      this.reminder.set(text.substring(0, start) + mention + text.substring(end));
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + mention.length, start + mention.length);
      }, 0);
    } else {
      const escaped = event.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const newText = this.reminder().replace(new RegExp(escaped + '\\s?', 'g'), '').trimEnd();
      this.reminder.set(newText ? newText + ' ' : '');
    }
  }

  insertTruoraContact(name: string) {
    const textarea = this.reminderTextarea.nativeElement;
    const start  = textarea.selectionStart;
    const end    = textarea.selectionEnd;
    const text   = this.reminder();
    const mention = name + ' ';
    this.reminder.set(text.substring(0, start) + mention + text.substring(end));
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + mention.length, start + mention.length);
    }, 0);
  }

  // ── Image upload handlers ─────────────────────────────────────────────────

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    this.processFile(file);
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.processFile(file);
    // Reset so the same file can be re-selected if removed and re-added
    input.value = '';
  }

  // Some browsers report an empty MIME type for .mov files, so the extension is a fallback.
  private getMediaKind(file: File): 'image' | 'video' | null {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (file.type.startsWith('video/') || VIDEO_EXTENSIONS.includes(extension)) {
      return VIDEO_TYPES.includes(file.type) || VIDEO_EXTENSIONS.includes(extension) ? 'video' : null;
    }
    if (IMAGE_TYPES.includes(file.type) || IMAGE_EXTENSIONS.includes(extension)) return 'image';
    return null;
  }

  private processFile(file: File | null) {
    this.fileError.set(null);
    if (!file) return;

    const kind = this.getMediaKind(file);
    if (!kind) {
      this.fileError.set('Formato no válido. Usa imágenes PNG, JPG o JPEG, o videos MP4, MOV o WEBM.');
      return;
    }

    const maxSizeMb = kind === 'video' ? MAX_VIDEO_SIZE_MB : MAX_IMAGE_SIZE_MB;
    if (file.size > maxSizeMb * 1024 * 1024) {
      const label = kind === 'video' ? 'El video' : 'La imagen';
      this.fileError.set(`${label} supera el límite de ${maxSizeMb} MB.`);
      return;
    }

    // Revoke previous object URL to avoid memory leaks
    const prev = this.previewUrl();
    if (prev) URL.revokeObjectURL(prev);

    this.selectedFile.set(file);
    this.previewUrl.set(URL.createObjectURL(file));
  }

  removeFile() {
    const prev = this.previewUrl();
    if (prev) URL.revokeObjectURL(prev);
    this.selectedFile.set(null);
    this.previewUrl.set(null);
    this.fileError.set(null);
  }

  triggerFilePicker() {
    this.fileInput.nativeElement.click();
  }

  // ── Send ──────────────────────────────────────────────────────────────────

  enviarATelegram() {
    if (!this.canSend) return;

    this.isSending.set(true);
    this.errorMessage.set(null);
    this.showSuccess.set(false);

    if (!this.isScheduledAtValid) {
      this.errorMessage.set('La fecha programada debe ser posterior a la fecha y hora actuales.');
      this.isSending.set(false);
      return;
    }

    const mensaje   = this.reminder();
    const enlaces   = this.enlacesValidos;
    const enlacesMarkdown = this.buildEnlacesMarkdown(enlaces);
    // The existing n8n workflow still reads the first link from the legacy single-link fields.
    const linkTexto = enlaces[0]?.texto ?? '';
    const linkUrl   = enlaces[0]?.url ?? '';
    const sendAt    = this.sendAtIso;
    const analistas = this.activeAnalistas;
    const tags      = this.activeTags;
    const file      = this.selectedFile();

    if (file) {
      // ── Escenario B: texto + imagen/video → multipart/form-data ───────────
      const tipoArchivo = this.getMediaKind(file) ?? 'image';
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('tipo_archivo', tipoArchivo);
      formData.append('mensaje', mensaje);
      formData.append('link_texto', linkTexto);
      formData.append('link_url', linkUrl);
      formData.append('enlaces', JSON.stringify(enlaces));
      formData.append('enlacesMarkdown', enlacesMarkdown);
      formData.append('imagen_url', '');
      formData.append('send_at', sendAt);
      formData.append('analistas', JSON.stringify(analistas));
      formData.append('tags', JSON.stringify(tags));

      this.http.post(environment.n8nWebhookUrl, formData)
        .subscribe({
          next: (res) => {
            console.log(`[Telegram] ✅ Enviado con ${tipoArchivo}. Respuesta n8n:`, res);
            this.logHistory('success');
            this.onSendSuccess();
          },
          error: (err) => {
            this.logHistory('error');
            console.error(`[Telegram] ❌ Error al enviar con ${tipoArchivo}:`, err);
            this.onSendError();
          }
        });
    } else {
      // ── Escenario A: solo texto → JSON ────────────────────────────────────
      const payload = {
        mensaje,
        imagen_url: '',
        enlace_texto: linkTexto,
        enlace_url: linkUrl,
        enlaces,
        enlacesMarkdown,
        send_at: sendAt,
        // Preserve the existing n8n fields while the workflow migrates names.
        link_texto: linkTexto,
        link_url: linkUrl,
        analistas,
        tags
      };

      this.http.post(environment.n8nWebhookUrl, payload)
        .subscribe({
          next: (res) => {
            console.log('[Telegram] ✅ Enviado como JSON. Respuesta n8n:', res);
            this.logHistory('success');
            this.onSendSuccess();
          },
          error: (err) => {
            this.logHistory('error');
            console.error('[Telegram] ❌ Error al enviar JSON:', err);
            this.onSendError();
          }
        });
    }
  }

  /** Guarda el envío en el cronograma (historial compartido). */
  private logHistory(status: 'success' | 'error') {
    const file = this.selectedFile();
    this.history.log({
      sentAt: this.sendAtIso,
      origin: 'announcement',
      status,
      message: this.reminder(),
      recipients: [...this.activeAnalistas, ...this.activeTags],
      mediaKind: file ? (this.getMediaKind(file) ?? 'image') : null,
      links: this.enlacesValidos
    });
  }

  private onSendSuccess() {
    this.showSuccess.set(true);
    this.isSending.set(false);
    setTimeout(() => {
      this.reminder.set('');
      this.enlaces.set([{ texto: '', url: '' }]);
      this.scheduledAt.set('');
      this.showSuccess.set(false);
      this.removeFile();
    }, 2000);
  }

  private onSendError() {
    this.errorMessage.set('Error al enviar. Intenta nuevamente.');
    this.isSending.set(false);
  }
}
