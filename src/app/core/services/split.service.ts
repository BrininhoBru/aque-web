import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SplitRule } from '../models';
import { EXPECTED_STATUS } from '../http/error.interceptor';
import { environment } from '../../../environments/environment';

export interface SplitPayload {
  items: { personId: string; percentage: number }[];
}

@Injectable({ providedIn: 'root' })
export class SplitService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/split`;

  getByMonth(year: number, month: number): Observable<SplitRule> {
    return this.http.get<SplitRule>(`${this.base}/${year}/${month}`, {
      // 404 é a regra ainda não configurada, não uma falha
      context: new HttpContext().set(EXPECTED_STATUS, 404),
    });
  }

  save(data: SplitPayload): Observable<SplitRule> {
    return this.http.put<SplitRule>(this.base, data);
  }
}
