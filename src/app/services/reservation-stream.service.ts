
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

import {
  Observable,
  defer,
  distinctUntilChanged,
  expand,
  map,
  retry,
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

    const request = (cursor?: string) => {

      const params = cursor
        ? new HttpParams().set('cursor', cursor)
        : new HttpParams();

      return this.http.get<StreamVersion>(
        this.url,
        { params }
      );
    };

    return defer(() => request().pipe(

      expand(
        response => request(response.version),
        1
      ),

      map(response => response.version),

      distinctUntilChanged()

    )).pipe(

      retry({
        delay: error => {

          console.warn(
            '[Streaming] Reconectando en 3 segundos:',
            error.status
          );

          return timer(3000);
        }
      })

    );
  }
}
