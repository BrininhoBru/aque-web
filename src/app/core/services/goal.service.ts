import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Goal } from '../models';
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

  create(data: GoalPayload): Observable<Goal> {
    return this.http.post<Goal>(this.base, data);
  }

  update(id: string, data: GoalPayload): Observable<Goal> {
    return this.http.put<Goal>(`${this.base}/${id}`, data);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  reorder(goalIds: string[]): Observable<void> {
    return this.http.put<void>(`${this.base}/order`, { goalIds });
  }
}
