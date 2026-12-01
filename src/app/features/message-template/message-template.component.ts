// ...existing code...
import { Component, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormArray, FormBuilder, FormGroup, FormControl } from '@angular/forms';
import { formatReviewDates } from '../../core/utils/review-dates';
import { toLocalDateStr } from '../../core/utils/date';

interface User {
  id: number;
  name: string;
}

interface Template {
  key: string;
  label: string;
  icon: string;
  text: string;
  url?: string;
}

@Component({
  selector: 'app-message-template',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './message-template.component.html',
  styleUrls: ['./message-template.component.scss']
})
export class MessageTemplateComponent {
  @Output() messageSelected = new EventEmitter<string>();
  @Output() mentionAction = new EventEmitter<{ name: string; checked: boolean }>();

  users: User[] = [
    { id: 4, name: '@MariAlejandra_Murcia' },
    { id: 5, name: '@cynthiaracas' },
    { id: 6, name: '@JMiroslawaEstrada' },
    { id: 7, name: '@Karenjuliethh' },
    { id: 8, name: '@GrisellQuiroz' },
    { id: 9, name: '@JohaGMora' },
    { id: 10, name: '@majovelasquez' },
    { id: 11, name: '@Erikcastro23' },
    { id: 12, name: '@ValentinaMesaB' },
    { id: 13, name: '@CristianMRojas' }

  ];

  form: FormGroup;
  templates: Template[] = [
    {
      key: 'acc',
      label: 'ACC ID',
      icon: '🚀',
      text: 'Buenas tardes team,\nSe asignó revisión de ACC ID del @fecha para @usuarios, ya se creó la subtarea en Jira, por favor me confirmas cuando quede Done. ✅'
    },
    {
      key: 'retro',
      label: 'Retro',
      icon: '📢',
      text: 'Team buenas tardes,\nPor favor recuerden que hoy tenemos Retro, para que por favor lo diligencien. Feliz turno y los @usuarios.'
    },
    {
      key: 'label',
      label: 'Label',
      icon: '🏷️',
      text: 'Buenas tardes team,\nSe asignó revisión de Label para @usuarios, ya se creó la subtarea en Jira, por favor confirmar cuando esté Done. 📌 ETA: ' 
    },
    {
      key: 'doc',
      label: 'Calidad Documento',
      icon: '📄',
      text: 'Buenas tardes Team,\nse asigno revisión calidad documento para @usuarios. ETA:'
    },
    {
      key: 'face',
      label: 'Calidad Face',
      icon: '👤',
      text: ' Buenas tardes Team,\nse asigno revisión calidad face para @usuarios. ETA:'
    },
    {
      key: 'risk',
      label: 'Reglas de Riesgo',
      icon: '⚠️',
      text: 'Buenas tardes Team,\nse asigno revisión de reglas de riesgo para @usuarios. ETA:'
    },

     {
      key: 'Tickets escalados',
      label: 'Update tickets escalados',
      icon: '🔄️',
      text: 'Update Tickets escalados:\n\n1. Manual - Inclusión de opción "No Binario" en campo de género OPT-382\nlink (opcional)\n(Sin acceso al enlace, ya que esta con restricción)\n\n2. Manual Review - Falla Cursor al diligenciar OCR en el campo MRZ - SUP 6746\nlink (opcional)\nSe escalado a Hadar.\n12/05/2026, ultima actualización "Sin avances en la solicitud"'
    },
    {
      key: ' new',
      label: 'Nuevos tickets',
      icon: '🔖',
      text: 'Buenas tardes team, se escaló ticket para: Inclusión de opción "No Binario" en campo de género SUP-7355',
      url: 'https://truora.atlassian.net/servicedesk/customer/portals'
    }
  ];
  activeTemplate = '';
  messageText = '';

  /** Días de la revisión de ACC ID, como "hace cuántos días" (0 = hoy). */
  reviewDays = [0];
  /** false mientras la fecha sea la de hoy puesta por defecto. */
  private datePicked = false;
  readonly today = toLocalDateStr(new Date());
  readonly minDate = `${new Date().getFullYear() - 1}-01-01`;

  /** Agrega la fecha elegida en el calendario; la primera reemplaza a la de hoy. */
  addReviewDate(input: HTMLInputElement): void {
    const value = input.value; // YYYY-MM-DD
    // Al escribir el año a mano llegan valores incompletos: se espera a que esté completo.
    if (!value || value < this.minDate || value > this.today) return;
    input.value = '';
    const daysAgo = Math.round((Date.parse(this.today) - Date.parse(value)) / (24 * 60 * 60 * 1000));
    const selected = this.datePicked ? [...this.reviewDays, daysAgo] : [daysAgo];
    this.reviewDays = [...new Set(selected)].sort((a, b) => b - a);
    this.datePicked = true;
    this.updateMessage();
  }

  get usesReviewDate(): boolean {
    return !!this.templates.find(t => t.key === this.activeTemplate)?.text.includes('@fecha');
  }

  reviewDate(daysAgo: number): Date {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date;
  }

  /** Quita una fecha; siempre queda al menos una. */
  removeReviewDay(daysAgo: number): void {
    if (this.reviewDays.length < 2) return;
    this.reviewDays = this.reviewDays.filter(d => d !== daysAgo);
    this.updateMessage();
  }

  private fill(text: string): string {
    return text
      .replace('@fecha', formatReviewDates(this.reviewDays.map(d => this.reviewDate(d))))
      .replace('@usuarios', this.selectedUsers.join(', '));
  }

  constructor(private fb: FormBuilder) {
    this.form = this.fb.group({
      users: this.fb.array(this.users.map(() => false)),
      selectAll: [false]
    });
  }

  get usersArray() {
    return this.form.get('users') as FormArray;
  }

  toggleSelectAll() {
    const checked = this.form.get('selectAll')?.value;
    this.usersArray.controls.forEach(ctrl => ctrl.setValue(checked));
    if (this.activeTemplate) {
      this.updateMessage();
    } else {
      this.users.forEach(u => this.mentionAction.emit({ name: u.name, checked }));
    }
  }

  onUserChange(index: number) {
    const allSelected = this.usersArray.value.every((v: boolean) => v);
    this.form.get('selectAll')?.setValue(allSelected, { emitEvent: false });
    if (this.activeTemplate) {
      this.updateMessage();
    } else {
      const checked = this.usersArray.value[index] as boolean;
      this.mentionAction.emit({ name: this.users[index].name, checked });
    }
  }

  get selectedUsers(): string[] {
    return this.users
      .filter((_, i) => this.usersArray.value[i])
      .map(u => u.name);
  }

  get message(): string {
    return this.fill(this.templates.find(t => t.key === this.activeTemplate)?.text || '');
  }

  selectTemplate(key: string) {
    if (this.activeTemplate === key) {
      // Desactivar: entrar en modo manual, no emitir nada
      this.activeTemplate = '';
      return;
    }
    this.activeTemplate = key;
    this.reviewDays = [0];
    this.datePicked = false;
    this.updateMessage();
  }

  updateMessage() {
    const template = this.templates.find(t => t.key === this.activeTemplate);
    this.messageText = template ? this.fill(template.text) : '';
    this.messageSelected.emit(this.messageText);
  }

  clearActiveTemplate() {
    this.activeTemplate = '';
  }

  getUserControl(i: number): FormControl {
    return this.usersArray.at(i) as FormControl;
  }
}
