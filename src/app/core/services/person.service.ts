import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Person } from '../models';
import { EXPECTED_STATUS } from '../http/error.interceptor';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PersonService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/persons`;

  // 400 é regra de negócio (nome repetido, pessoa em uso): a tela mostra o motivo na janela
  private refusal() {
    return { context: new HttpContext().set(EXPECTED_STATUS, 400) };
  }

  getAll(): Observable<Person[]> {
    return this.http.get<Person[]>(this.base);
  }

  create(data: { name: string }): Observable<Person> {
    return this.http.post<Person>(this.base, data, this.refusal());
  }

  update(id: string, data: { name: string }): Observable<Person> {
    return this.http.put<Person>(`${this.base}/${id}`, data, this.refusal());
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`, this.refusal());
  }
}
