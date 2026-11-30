import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, distinctUntilChanged, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface ChatResponse {
  tipContent: string;
  sources?: string[];
}

@Injectable({
  providedIn: 'root'
})
export class AiChatService {
  private chatHistory: ChatMessage[] = [];

  constructor(private http: HttpClient, private authService: AuthService) {
    // Cada usuario empieza con su propio historial.
    this.authService.currentUser$
      .pipe(map(user => user?.id ?? ''), distinctUntilChanged())
      .subscribe(() => this.clearHistory());
  }

  sendMessage(message: string): Observable<ChatResponse> {
    this.chatHistory.push({
      role: 'user',
      content: message,
      timestamp: new Date()
    });

    return this.http.post<ChatResponse>(
      environment.n8nChatWebhookUrl,
      { 
        message: message,
        sessionId: this.authService.getCurrentUser()?.id ?? 'anonimo',
        history: this.chatHistory,
      }
    );
  }

  addAssistantMessage(content: string): void {
    this.chatHistory.push({
      role: 'assistant',
      content,
      timestamp: new Date()
    });
  }

  getChatHistory(): ChatMessage[] {
    return this.chatHistory;
  }

  clearHistory(): void {
    this.chatHistory = [];
  }
}
