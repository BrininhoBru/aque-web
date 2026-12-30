import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Asset, AssetSyncResult, AssetType, PluggyConnectionStatus } from '../models';
import { EXPECTED_STATUS } from '../http/error.interceptor';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AssetService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/assets`;

  getAll(personId?: string): Observable<Asset[]> {
    const params = personId ? new HttpParams().set('personId', personId) : undefined;
    return this.http.get<Asset[]>(this.base, { params });
  }

  create(data: {
    name: string;
    type: AssetType;
    currentValue: number;
    personId: string | null;
  }): Observable<Asset> {
    return this.http.post<Asset>(this.base, data);
  }

  update(
    id: string,
    data: { name: string; type: AssetType; currentValue: number; personId: string | null },
  ): Observable<Asset> {
    return this.http.put<Asset>(`${this.base}/${id}`, data);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`, {
      // a janela de exclusão explica qualquer falha
      context: new HttpContext().set(EXPECTED_STATUS, 'any'),
    });
  }

  /** goalId nulo marca os ativos como "não é de caixinha" */
  setGoal(assetIds: string[], goalId: string | null): Observable<void> {
    return this.http.put<void>(`${this.base}/goal`, { assetIds, goalId });
  }

  sync(): Observable<AssetSyncResult> {
    return this.http.post<AssetSyncResult>(`${this.base}/sync`, null);
  }

  getConnections(): Observable<PluggyConnectionStatus[]> {
    return this.http.get<PluggyConnectionStatus[]>(`${this.base}/connections`);
  }
}
