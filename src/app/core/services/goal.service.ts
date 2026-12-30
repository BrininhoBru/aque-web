import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Goal, GoalAvailability } from '../models';
import { EXPECTED_STATUS } from '../http/error.interceptor';
import { environment } from '../../../environments/environment';

export interface GoalPayload {
  name: string;
  targetAmount: number | null;
  targetDate: string | null;
}

@Injectable({ providedIn: 'root' })
export class GoalService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/goals`;

  getAll(): Observable<Goal[]> {
    return this.http.get<Goal[]>(this.base);
  }

  getAvailability(): Observable<GoalAvailability> {
    return this.http.get<GoalAvailability>(`${this.base}/availability`);
  }

  create(data: GoalPayload): Observable<Goal> {
    return this.http.post<Goal>(this.base, data);
  }

  update(id: string, data: GoalPayload): Observable<Goal> {
    return this.http.put<Goal>(`${this.base}/${id}`, data);
  }

  complete(id: string): Observable<Goal> {
    return this.http.post<Goal>(`${this.base}/${id}/complete`, null);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`, {
      // a janela de exclusão explica qualquer falha
      context: new HttpContext().set(EXPECTED_STATUS, 'any'),
    });
  }

  reorder(goalIds: string[]): Observable<void> {
    return this.http.put<void>(`${this.base}/order`, { goalIds });
  }
}
