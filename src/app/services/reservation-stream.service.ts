import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

import {
  Observable,
  defer,
  distinctUntilChanged,
  expand,
  map,
  retry,
  switchMap,
  timeout,
  timer
} from 'rxjs';

import { environment } from '../../environments/environment';

interface StreamVersion {
  version: string;
}

@Injectable({ providedIn: 'root' })
export class ReservationStreamService {

  private readonly url =
    `${environment.apiBaseUrl}/reservations/stream`;

  constructor(private http: HttpClient) {}

  watch(): Observable<string> {

    const request = (cursor?: string): Observable<StreamVersion> => {
      const params = cursor
        ? new HttpParams().set('cursor', cursor)
        : new HttpParams();

      return this.http.get<StreamVersion>(this.url, { params }).pipe(
        // El BFF mantiene el long polling hasta 15 segundos.
        // Este límite permite reconectar si la conexión queda colgada.
        timeout({ first: 20000 })
      );
    };

    return defer(() => request().pipe(
      expand(
        response =>
          // Evita un ciclo de peticiones demasiado rápido si el servidor
          // responde inmediatamente en vez de mantener la espera del long polling.
          timer(1000).pipe(
            switchMap(() => request(response.version))
          ),
        1
      ),
      map(response => response.version),
      distinctUntilChanged()
    )).pipe(
      retry({
        delay: error => {
          console.warn(
            '[Streaming] Conexión interrumpida. Reintentando en 3 segundos:',
            error?.status ?? error?.message ?? error
          );
          return timer(3000);
        }
      })
    );
  }
}
