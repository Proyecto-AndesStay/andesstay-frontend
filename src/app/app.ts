import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterOutlet, RouterLink } from '@angular/router';
import { AuthService } from './services/auth.service';
import { environment } from '../environments/environment';
import { interval, Subscription } from 'rxjs';
import { ReservationStreamService } from './services/reservation-stream.service';

interface Reservation {
  id?: number;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  roomType: string;
  checkInDate: string;
  checkOutDate: string;
  specialRequests?: string;
  status: string;
}

interface Unit {
  id: number;
  name: string;
  location: string;
  type: string;
  priceNumeric: number;
  pricePerNight: string;
  capacity: string;
  description: string;
  features: string[];
  image: string;
}

interface AuditLog {
  id: number;
  timestamp: string;
  user: string;
  action: string;
  details: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink],
  template: `
    <div class="app-shell">
      <!-- NAVEGACIÓN INTERNA -->
      <aside *ngIf="authService.isLoggedIn()" class="sidebar">
        <a class="brand" href="#" (click)="$event.preventDefault(); switchTab('home')">
          <span class="brand-mark">A</span>
          <span class="brand-copy">
            <strong>AndesStay</strong>
            <small>ALOJAMIENTOS EN CHILE</small>
          </span>
        </a>

        <div class="account-card">
          <div class="account-avatar">
            {{ (authService.getActiveAccount()?.name || 'U').charAt(0).toUpperCase() }}
          </div>
          <div class="account-info">
            <strong>{{ authService.getActiveAccount()?.name || 'Usuario' }}</strong>
            <small>{{ authService.getActiveAccount()?.username }}</small>
          </div>
          <span class="account-status" title="Sesión iniciada"></span>
        </div>

        <div class="nav-label">MENÚ PRINCIPAL</div>
        <nav class="side-nav">
          <button (click)="switchTab('home')" [class.active]="currentTab === 'home' && !isAdminRoute()">
            <span class="nav-icon">⌂</span><span>Inicio</span>
          </button>
          <button *ngIf="!isOnlyAuditor()" (click)="switchTab('catalog')" [class.active]="currentTab === 'catalog' && !isAdminRoute()">
            <span class="nav-icon">⌖</span><span>Explorar alojamientos</span>
          </button>
          <button *ngIf="!isOnlyAuditor()" (click)="switchTab('reservations')" [class.active]="currentTab === 'reservations' && !isAdminRoute()">
            <span class="nav-icon">▣</span><span>Nueva reserva</span>
          </button>
          <div *ngIf="canManageReservations() || canViewAudit()" class="nav-label nav-label-spaced">GESTIÓN</div>
          <button *ngIf="canManageReservations()" (click)="switchTab('admin-reservations')" [class.active]="currentTab === 'admin-reservations' && !isAdminRoute()">
            <span class="nav-icon">▤</span><span>Gestión de reservas</span>
          </button>
          <button *ngIf="canViewAudit()" (click)="switchTab('audit')" [class.active]="currentTab === 'audit' && !isAdminRoute()">
            <span class="nav-icon">◷</span><span>Auditoría y trazabilidad</span>
          </button>
          <div *ngIf="isAdminUser()" class="nav-label nav-label-spaced">HERRAMIENTAS TÉCNICAS</div>
          <button *ngIf="isAdminUser()" (click)="navigateToMq()" [class.active]="isAdminRoute()">
            <span class="nav-icon">⇄</span><span>Mensajería y Broker</span>
          </button>
          <a *ngIf="isAdminUser()" href="http://100.55.187.142:8090" target="_blank" rel="noopener noreferrer">
            <span class="nav-icon">⚡</span><span>Kafka UI <small class="external-mark">↗</small></span>
          </a>
          <a *ngIf="isAdminUser()" href="http://100.55.187.142:15673" target="_blank" rel="noopener noreferrer">
            <span class="nav-icon">🐰</span><span>RabbitMQ UI <small class="external-mark">↗</small></span>
          </a>
        </nav>

        <div class="sidebar-bottom">
          <div class="sidebar-help">
            <span class="help-icon">?</span>
            <div><strong>¿Necesitas ayuda?</strong><small>Consulta en recepción.</small></div>
          </div>
        </div>
      </aside>

      <main class="app-main">
        <!-- BARRA SUPERIOR -->
        <header class="topbar">
          <div class="topbar-brand" *ngIf="!authService.isLoggedIn()">
            <span class="brand-mark">A</span>
            <span class="brand-copy"><strong>AndesStay</strong><small>ALOJAMIENTOS EN CHILE</small></span>
          </div>
          <div class="topbar-context" *ngIf="authService.isLoggedIn()">
            <span class="context-dot"></span>
            <span>AndesStay</span><span class="context-divider">/</span>
            <span>{{ currentTab === 'catalog' ? 'Alojamientos' : currentTab === 'reservations' ? 'Nueva reserva' : currentTab === 'admin-reservations' ? 'Gestión de reservas' : currentTab === 'audit' ? 'Auditoría' : isAdminRoute() ? 'Mensajería y Broker' : 'Inicio' }}</span>
          </div>
          <div class="topbar-actions">
            <span class="secure-note"><span class="secure-icon">✓</span> Plataforma de reservas</span>
            <button *ngIf="!authService.isLoggedIn() && !(authService.isLoading$ | async)" class="button button-primary button-small" (click)="login()">
              Iniciar sesión
            </button>
            <span *ngIf="authService.isLoading$ | async" class="loading-note">Validando sesión...</span>
            <div *ngIf="authService.isLoggedIn()" class="topbar-user">
              <span class="topbar-avatar">{{ (authService.getActiveAccount()?.name || 'U').charAt(0).toUpperCase() }}</span>
              <span>{{ authService.getActiveAccount()?.name || 'Usuario' }}</span>
            </div>
            <button *ngIf="authService.isLoggedIn()" type="button" class="topbar-logout" (click)="logout()" aria-label="Cerrar sesión">
              <span aria-hidden="true">↪</span> Cerrar sesión
            </button>
          </div>
        </header>

        <div class="page-container">
          <!-- MENSAJES -->
          <div *ngIf="successMessage" class="alert alert-success">
            <span class="alert-symbol">✓</span><span>{{ successMessage }}</span>
          </div>
          <div *ngIf="errorMessage" class="alert alert-error">
            <span class="alert-symbol">!</span><span>{{ errorMessage }}</span>
          </div>

          <!-- RUTA ADMINISTRATIVA -->
          <router-outlet *ngIf="isAdminRoute()"></router-outlet>

          <!-- INICIO PARA PERSONAL ADMINISTRATIVO -->
          <section *ngIf="authService.isLoggedIn() && currentTab === 'home' && !isAdminRoute() && (isAdminUser() || isRecepcionistaUser() || isAuditorUser())" class="page-section">
            <div class="page-heading">
              <div>
                <span class="eyebrow">CENTRO DE OPERACIONES</span>
                <h1>Panel de control</h1>
                <p>Resumen de actividad y herramientas de gestión de AndesStay.</p>
              </div>
              <span class="role-chip">{{ userRoles.length ? userRoles.join(' · ') : 'USUARIO' }}</span>
            </div>

            <div class="stats-grid">
              <article class="stat-card">
                <div class="stat-top"><span>Total de reservas</span><span class="stat-icon blue">▣</span></div>
                <strong>{{ reservations.length }}</strong>
                <small>Registros en el sistema</small>
              </article>
              <article class="stat-card">
                <div class="stat-top"><span>Confirmadas / En estadía</span><span class="stat-icon green">✓</span></div>
                <strong>{{ confirmedCount }}</strong>
                <small>Reservas confirmadas o activas</small>
              </article>
              <article class="stat-card">
                <div class="stat-top"><span>Pendientes</span><span class="stat-icon amber">◷</span></div>
                <strong>{{ pendingCount }}</strong>
                <small>Esperando confirmación</small>
              </article>
              <article class="stat-card">
                <div class="stat-top"><span>Mensajería y eventos</span><span class="stat-icon violet">⇄</span></div>
                <strong class="stat-text">Kafka + RabbitMQ</strong>
                <small>Streaming y mensajería</small>
              </article>
            </div>

            <div class="dashboard-grid">
              <article class="surface-card">
                <div class="card-heading">
                  <div><span class="eyebrow">CUENTA</span><h2>Perfil y permisos</h2></div>
                  <span class="heading-icon">♙</span>
                </div>
                <div class="profile-details">
                  <div><span>Nombre</span><strong>{{ authService.getActiveAccount()?.name || 'No disponible' }}</strong></div>
                  <div><span>Correo</span><strong class="break-word">{{ authService.getActiveAccount()?.username || 'No disponible' }}</strong></div>
                  <div><span>Rol activo</span><strong>{{ userRoles.length ? userRoles.join(', ') : 'CLIENTE / HUÉSPED' }}</strong></div>
                </div>
                <div class="permission-block">
                  <span class="field-caption">Permisos asociados al rol</span>
                  <div class="tag-list">
                    <span *ngFor="let perm of rolePermissions" class="soft-tag">✓ {{ perm }}</span>
                  </div>
                </div>
              </article>

              <article class="surface-card">
                <div class="card-heading">
                  <div><span class="eyebrow">PLATAFORMA</span><h2>Arquitectura del sistema</h2></div>
                  <span class="heading-icon">⌘</span>
                </div>
                <div class="architecture-list">
                  <div><span class="architecture-bullet blue-bullet"></span><p><strong>Infraestructura</strong><small>AWS EC2 · Docker Compose · BFF</small></p></div>
                  <div><span class="architecture-bullet green-bullet"></span><p><strong>Autenticación</strong><small>Microsoft Entra ID · JWT · RBAC</small></p></div>
                  <div><span class="architecture-bullet amber-bullet"></span><p><strong>Mensajería</strong><small>RabbitMQ · procesos asíncronos</small></p></div>
                  <div><span class="architecture-bullet violet-bullet"></span><p><strong>Event streaming</strong><small>Apache Kafka · auditoría y eventos</small></p></div>
                </div>
              </article>
            </div>

            <article *ngIf="!isOnlyAuditor()" class="action-banner">
              <div><span class="eyebrow">ACCESOS RÁPIDOS</span><h2>¿Qué deseas hacer hoy?</h2><p>Consulta los alojamientos disponibles o registra una nueva reserva.</p></div>
              <div class="action-buttons">
                <button class="button button-light" (click)="switchTab('catalog')">Explorar alojamientos <span>→</span></button>
                <button class="button button-outline-light" (click)="switchTab('reservations')">Crear reserva</button>
              </div>
            </article>
          </section>

          <!-- INICIO PARA HUÉSPEDES AUTENTICADOS -->
          <section *ngIf="authService.isLoggedIn() && currentTab === 'home' && !isAdminRoute() && !isAdminUser() && !isRecepcionistaUser() && !isAuditorUser()" class="page-section">
            <section class="hero-section">
              <div class="hero-copy">
                <span class="eyebrow hero-eyebrow">DESCUBRE CHILE CON ANDESSTAY</span>
                <h1>Tu próxima escapada<br><em>comienza aquí.</em></h1>
                <p>Encuentra cabañas, suites y alojamientos especiales en algunos de los destinos más atractivos de Chile.</p>
                <div class="hero-actions">
                  <button class="button button-primary button-large" (click)="switchTab('catalog')">Explorar alojamientos <span>→</span></button>
                  <button class="button button-quiet" (click)="switchTab('reservations')">Crear una reserva</button>
                </div>
                <div class="hero-assurance"><span>✓</span> Reserva registrada en la plataforma <span class="assurance-separator">·</span> Pago presencial en recepción</div>
              </div>
              <div class="hero-photo">
                <img src="https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1100&q=85" alt="Habitación de hotel con cama matrimonial y decoración cálida">
                <div class="photo-caption"><span>HABITACIONES Y SUITES</span><strong>Espacios preparados para tu descanso</strong></div>
              </div>
            </section>

            <section class="trust-strip">
              <div><span class="trust-icon">⌕</span><p><strong>Explora alojamientos</strong><small>Opciones para distintos viajes.</small></p></div>
              <div><span class="trust-icon">✓</span><p><strong>Seguimiento de reserva</strong><small>Consulta el estado registrado.</small></p></div>
              <div><span class="trust-icon">♙</span><p><strong>Acceso autenticado</strong><small>Inicio de sesión con Microsoft.</small></p></div>
            </section>

            <section class="featured-section">
              <div class="section-heading">
                <div><span class="eyebrow">INSPÍRATE PARA TU VIAJE</span><h2>Alojamientos destacados</h2><p>Descubre algunas de las opciones de la red AndesStay.</p></div>
                <button class="text-link" (click)="switchTab('catalog')">Ver todos <span>→</span></button>
              </div>
              <div class="featured-grid">
                <article *ngFor="let unit of catalogUnits.slice(0, 3)" class="featured-card">
                  <div class="featured-image"><img [src]="unit.image" [alt]="unit.name" loading="lazy"><span class="image-label">{{ unit.type }}</span></div>
                  <div class="featured-content">
                    <div class="featured-location">{{ unit.location }}</div>
                    <h3>{{ unit.name }}</h3>
                    <div class="featured-bottom"><strong>{{ unit.pricePerNight }} <small>/ noche</small></strong><button (click)="selectUnitForReservation(unit.name)">Ver opción →</button></div>
                  </div>
                </article>
              </div>
            </section>
          </section>

          <!-- CATÁLOGO -->
          <section *ngIf="authService.isLoggedIn() && currentTab === 'catalog' && !isAdminRoute() && !isOnlyAuditor()" class="page-section">
            <div class="catalog-hero">
              <div><span class="eyebrow">RED ANDESSTAY</span><h1>Encuentra un lugar<br>para desconectar.</h1><p>Explora alojamientos en distintos destinos de Chile y encuentra el espacio ideal para tu viaje.</p></div>
              <div class="catalog-hero-image"><img src="https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=85" alt="Interior de una habitación de hotel acogedora"></div>
            </div>

            <div class="search-panel">
              <label class="search-field"><span>⌕</span><div><small>DESTINO O ALOJAMIENTO</small><input type="text" [(ngModel)]="catalogSearch" placeholder="Ej. Pucón, Chiloé, Valle del Elqui..."></div></label>
              <label class="filter-field"><span>TIPO DE ALOJAMIENTO</span><select [(ngModel)]="catalogTypeFilter">
                <option value="ALL">Todos los alojamientos</option>
                <option value="Cabaña Estándar">Cabaña estándar</option>
                <option value="Suite Montaña">Suite montaña</option>
                <option value="Habitación Familiar">Habitación familiar</option>
                <option value="Lodge de Interés Especial">Lodge de interés especial</option>
              </select></label>
              <button class="button button-primary search-button" (click)="catalogSearch = catalogSearch.trim()">Buscar <span>→</span></button>
            </div>

            <div class="section-heading catalog-results-heading">
              <div><span class="eyebrow">DESCUBRE TU PRÓXIMA ESTADÍA</span><h2>{{ filteredCatalogUnits.length }} alojamientos disponibles en el catálogo</h2><p>Selecciona una opción para revisar sus detalles y continuar con la reserva.</p></div>
            </div>

            <div class="catalog-grid">
              <article *ngFor="let unit of filteredCatalogUnits" class="stay-card">
                <div class="stay-image"><img [src]="unit.image" [alt]="unit.name" loading="lazy"><span class="stay-type">{{ unit.type }}</span></div>
                <div class="stay-content">
                  <div class="stay-location"><span>⌖</span>{{ unit.location }}</div>
                  <h3>{{ unit.name }}</h3>
                  <p class="stay-description">{{ unit.description }}</p>
                  <div class="stay-capacity">♙ {{ unit.capacity }}</div>
                  <div class="feature-list"><span *ngFor="let feat of unit.features">{{ feat }}</span></div>
                  <div class="stay-footer">
                    <div><strong>{{ unit.pricePerNight }}</strong><small>por noche</small></div>
                    <button class="button button-primary" (click)="selectUnitForReservation(unit.name)">Reservar <span>→</span></button>
                  </div>
                </div>
              </article>
            </div>
            <div *ngIf="filteredCatalogUnits.length === 0" class="empty-state">
              <span class="empty-icon">⌕</span><h3>No encontramos alojamientos</h3><p>Prueba con otro destino o cambia el tipo de alojamiento seleccionado.</p>
              <button class="button button-secondary" (click)="catalogSearch = ''; catalogTypeFilter = 'ALL'">Limpiar búsqueda</button>
            </div>
          </section>

          <!-- FORMULARIO DE RESERVA -->
          <section *ngIf="authService.isLoggedIn() && currentTab === 'reservations' && !isAdminRoute() && !isOnlyAuditor()" class="page-section">
            <div class="page-heading">
              <div><span class="eyebrow">ANDESSTAY · RESERVAS</span><h1>Prepara tu estadía</h1><p>Completa los datos de tu viaje. Revisa las fechas y el alojamiento antes de enviar tu solicitud.</p></div>
              <span class="secure-pill"><span>✓</span> Acceso autenticado</span>
            </div>

            <div class="booking-layout">
              <section class="surface-card booking-form-card">
                <div class="card-heading">
                  <div><span class="eyebrow">NUEVA SOLICITUD</span><h2>Datos del huésped y la estadía</h2><p>Los campos marcados con * son obligatorios.</p></div>
                  <span class="heading-icon">▣</span>
                </div>
                <form (ngSubmit)="submitReservation()" class="booking-form">
                  <div class="form-section-title"><span>01</span><strong>Información de contacto</strong></div>
                  <div class="form-grid">
                    <label class="form-field"><span>Nombre completo *</span><input type="text" [(ngModel)]="newReservation.guestName" name="guestName" placeholder="Ej. Marcela Contreras" required></label>
                    <label class="form-field"><span>Correo electrónico *</span><input type="email" [(ngModel)]="newReservation.guestEmail" name="guestEmail" placeholder="ejemplo&#64;correo.cl" required></label>
                    <label class="form-field full-field"><span>Teléfono de contacto <small>(opcional)</small></span><input type="text" [(ngModel)]="newReservation.guestPhone" name="guestPhone" placeholder="+56 9 1234 5678"></label>
                  </div>

                  <div class="form-section-title"><span>02</span><strong>Detalles del alojamiento</strong></div>
                  <div class="form-grid">
                    <label class="form-field full-field"><span>Alojamiento seleccionado *</span><select [(ngModel)]="newReservation.roomType" name="roomType" required>
                      <option *ngFor="let unit of catalogUnits" [value]="unit.name">{{ unit.name }} — {{ unit.location }} ({{ unit.pricePerNight }} / noche)</option>
                    </select></label>
                    <label class="form-field"><span>Fecha de Check-In *</span><input type="date" [(ngModel)]="newReservation.checkInDate" name="checkInDate" [min]="todayIso" max="2030-12-31" required></label>
                    <label class="form-field"><span>Fecha de Check-Out *</span><input type="date" [(ngModel)]="newReservation.checkOutDate" name="checkOutDate" [min]="newReservation.checkInDate || todayIso" max="2030-12-31" required></label>
                    <label class="form-field full-field"><span>Peticiones especiales <small>(opcional)</small></span><textarea [(ngModel)]="newReservation.specialRequests" name="specialRequests" rows="3" placeholder="Cuéntanos si necesitas algo especial para tu estadía..."></textarea></label>
                  </div>

                  <div class="booking-total">
                    <div><span class="eyebrow">RESUMEN DE ESTADÍA</span><strong *ngIf="estimatedNights > 0">{{ estimatedNights }} {{ estimatedNights === 1 ? 'noche' : 'noches' }} × {{ formatClp(selectedNightlyRate) }}</strong><strong *ngIf="estimatedNights <= 0">Selecciona tus fechas</strong><small *ngIf="estimatedNights <= 0">El total estimado aparecerá cuando las fechas sean válidas.</small></div>
                    <div class="total-price" *ngIf="estimatedNights > 0"><small>TOTAL ESTIMADO</small><strong>{{ formatClp(estimatedTotal) }}</strong></div>
                  </div>

                  <div class="payment-notice"><span class="payment-icon">i</span><div><strong>Pago presencial en recepción</strong><p>Esta plataforma no realiza cobros en línea. El pago se efectúa directamente en recepción al momento del Check-In. No ingreses datos de tarjetas aquí.</p></div></div>

                  <div class="form-actions"><span>Al enviar, se registrará tu solicitud de reserva.</span><button type="submit" class="button button-primary button-large" [disabled]="saving">{{ saving ? 'Procesando solicitud...' : 'Enviar solicitud de reserva →' }}</button></div>
                </form>
              </section>

              <aside class="booking-aside">
                <article class="surface-card booking-side-card">
                  <span class="eyebrow">TU RESERVA</span><h3>Un proceso simple y claro</h3>
                  <div class="booking-step"><span>1</span><p><strong>Completa tus datos</strong><small>Indica quién viaja y las fechas de estadía.</small></p></div>
                  <div class="booking-step"><span>2</span><p><strong>Envía tu solicitud</strong><small>La plataforma registra la reserva en el sistema.</small></p></div>
                  <div class="booking-step"><span>3</span><p><strong>Consulta el estado</strong><small>Podrás revisar la actualización de tu reserva.</small></p></div>
                </article>
                <article class="support-card"><span>¿Tienes dudas?</span><strong>Estamos para ayudarte.</strong><p>Si necesitas asistencia con tu estadía, consulta con el equipo de recepción.</p></article>
              </aside>
            </div>

            <section class="surface-card table-card reservation-history">
              <div class="section-heading">
                <div><span class="eyebrow">SEGUIMIENTO</span><h2>Reservas registradas</h2><p>Consulta el estado de las reservas disponibles en el sistema.</p></div>
                <button class="button button-secondary button-small" (click)="loadReservations()">↻ Actualizar</button>
              </div>
              <div class="table-scroll">
                <table class="data-table">
                  <thead><tr><th>ID</th><th>Huésped</th><th>Alojamiento</th><th>Fechas</th><th>Estado</th></tr></thead>
                  <tbody>
                    <tr *ngFor="let r of reservations">
                      <td class="table-id">#{{ r.id }}</td><td>{{ r.guestName }}</td><td>{{ r.roomType || 'Cabaña Bosque Andino' }}</td><td>{{ r.checkInDate }} al {{ r.checkOutDate }}</td>
                      <td><span [ngStyle]="getStatusBadgeStyle(r.status)" class="status-badge">{{ r.status }}</span></td>
                    </tr>
                    <tr *ngIf="reservations.length === 0 && !loading"><td colspan="5" class="table-empty">Todavía no hay reservas registradas.</td></tr>
                    <tr *ngIf="loading"><td colspan="5" class="table-empty">Cargando reservas...</td></tr>
                  </tbody>
                </table>
              </div>
            </section>
          </section>

          <!-- GESTIÓN DE RESERVAS -->
          <section *ngIf="authService.isLoggedIn() && currentTab === 'admin-reservations' && !isAdminRoute() && canManageReservations()" class="page-section">
            <div class="page-heading">
              <div><span class="eyebrow">OPERACIONES · RESERVAS</span><h1>Gestión de reservas</h1><p>Supervisa las solicitudes y administra el ciclo de estadía de los huéspedes.</p></div>
              <button class="button button-secondary" (click)="loadReservations()">↻ Actualizar listado</button>
            </div>
            <div class="stats-grid compact-stats">
              <article class="stat-card"><div class="stat-top"><span>Reservas totales</span><span class="stat-icon blue">▣</span></div><strong>{{ reservations.length }}</strong></article>
              <article class="stat-card"><div class="stat-top"><span>Confirmadas / activas</span><span class="stat-icon green">✓</span></div><strong>{{ confirmedCount }}</strong></article>
              <article class="stat-card"><div class="stat-top"><span>Pendientes</span><span class="stat-icon amber">◷</span></div><strong>{{ pendingCount }}</strong></article>
            </div>
            <section class="surface-card table-card">
              <div class="section-heading">
                <div><span class="eyebrow">CONTROL OPERATIVO</span><h2>Listado general</h2><p>Filtra por huésped, estado o alojamiento y ejecuta las acciones correspondientes.</p></div>
                <label class="table-search"><span>⌕</span><input type="text" [(ngModel)]="reservationSearch" placeholder="Buscar reserva..."></label>
              </div>
              <div class="table-scroll">
                <table class="data-table">
                  <thead><tr><th>ID</th><th>Huésped</th><th>Alojamiento</th><th>Fechas</th><th>Estado</th><th>Acciones</th></tr></thead>
                  <tbody>
                    <tr *ngFor="let r of filteredReservations">
                      <td class="table-id">#{{ r.id }}</td><td><strong>{{ r.guestName }}</strong></td><td>{{ r.roomType || 'Cabaña Bosque Andino' }}</td><td>{{ r.checkInDate }} al {{ r.checkOutDate }}</td>
                      <td><span [ngStyle]="getStatusBadgeStyle(r.status)" class="status-badge">{{ r.status }}</span></td>
                      <td><div class="table-actions">
                        <button *ngIf="r.status === 'CREADA'" class="mini-action action-confirm" (click)="changeStatus(r.id, 'CONFIRMADA')">Confirmar</button>
                        <button *ngIf="r.status === 'CONFIRMADA'" class="mini-action action-checkin" (click)="changeStatus(r.id, 'EN_ESTADIA')">Check-In</button>
                        <button *ngIf="r.status === 'EN_ESTADIA'" class="mini-action action-checkout" (click)="changeStatus(r.id, 'CHECKOUT')">Check-Out</button>
                        <button *ngIf="r.status === 'CREADA' || r.status === 'CONFIRMADA'" class="mini-action action-cancel" (click)="changeStatus(r.id, 'CANCELADA')">Cancelar</button>
                        <button *ngIf="isAdminUser()" class="mini-action action-delete" (click)="deleteReservation(r.id)">Eliminar</button>
                      </div></td>
                    </tr>
                    <tr *ngIf="filteredReservations.length === 0 && !loading"><td colspan="6" class="table-empty">No hay reservas que coincidan con la búsqueda.</td></tr>
                    <tr *ngIf="loading"><td colspan="6" class="table-empty">Cargando reservas...</td></tr>
                  </tbody>
                </table>
              </div>
            </section>
          </section>

          <!-- AUDITORÍA -->
          <section *ngIf="authService.isLoggedIn() && currentTab === 'audit' && !isAdminRoute() && canViewAudit()" class="page-section">
            <div class="page-heading">
              <div><span class="eyebrow">SEGURIDAD · TRAZABILIDAD</span><h1>Auditoría del sistema</h1><p>Consulta los eventos y cambios registrados por los servicios de AndesStay.</p></div>
              <button class="button button-primary" (click)="refreshAuditLogs()">↻ Sincronizar eventos</button>
            </div>
            <section class="surface-card table-card">
              <div class="section-heading">
                <div><span class="eyebrow">REGISTRO DE EVENTOS</span><h2>Actividad reciente</h2><p>Eventos recibidos desde el servicio de auditoría.</p></div>
                <span class="live-indicator"><span></span> Registro de eventos</span>
              </div>
              <div class="table-scroll">
                <table class="data-table">
                  <thead><tr><th>ID evento</th><th>Marca de tiempo</th><th>Usuario</th><th>Acción / evento</th><th>Detalles</th></tr></thead>
                  <tbody>
                    <tr *ngFor="let log of auditLogs">
                      <td class="table-id">#AUD-{{ log.id }}</td><td>{{ log.timestamp }}</td><td class="break-word">{{ log.user }}</td>
                      <td><span class="event-tag">{{ log.action }}</span></td><td>{{ log.details }}</td>
                    </tr>
                    <tr *ngIf="auditLogs.length === 0"><td colspan="5" class="table-empty">No hay eventos registrados. Sincroniza los logs o realiza una acción para generar actividad.</td></tr>
                  </tbody>
                </table>
              </div>
            </section>
          </section>

          <!-- PORTADA PARA VISITANTES NO AUTENTICADOS -->
          <section *ngIf="!authService.isLoggedIn() && !(authService.isLoading$ | async)" class="guest-page">
            <section class="hero-section guest-hero">
              <div class="hero-copy">
                <span class="eyebrow hero-eyebrow">DESCUBRE CHILE CON ANDESSTAY</span>
                <h1>Hay lugares que<br><em>se quedan contigo.</em></h1>
                <p>Explora cabañas, suites y alojamientos especiales en destinos únicos de Chile. Tu próxima experiencia comienza con AndesStay.</p>
                <div class="hero-actions">
                  <button class="button button-primary button-large" (click)="login()">Iniciar sesión para reservar <span>→</span></button>
                </div>
                <div class="hero-assurance"><span>✓</span> Acceso mediante Microsoft Entra ID <span class="assurance-separator">·</span> Pago presencial en recepción</div>
              </div>
              <div class="hero-photo">
                <img src="https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1100&q=85" alt="Habitación de hotel con cama matrimonial y decoración cálida">
                <div class="photo-caption"><span>HABITACIONES ANDESSTAY</span><strong>Tu descanso comienza aquí</strong></div>
              </div>
            </section>
            <section class="trust-strip">
              <div><span class="trust-icon">⌕</span><p><strong>Distintos destinos</strong><small>Opciones a lo largo de Chile.</small></p></div>
              <div><span class="trust-icon">✓</span><p><strong>Seguimiento de reserva</strong><small>Consulta el estado de tu solicitud.</small></p></div>
              <div><span class="trust-icon">♙</span><p><strong>Acceso autenticado</strong><small>Inicio de sesión con Microsoft.</small></p></div>
            </section>
            <section class="featured-section">
              <div class="section-heading"><div><span class="eyebrow">DESCUBRE ANDESSTAY</span><h2>Algunos de nuestros alojamientos</h2><p>Conoce parte de la oferta disponible en nuestra red.</p></div></div>
              <div class="featured-grid">
                <article *ngFor="let unit of catalogUnits.slice(0, 3)" class="featured-card">
                  <div class="featured-image"><img [src]="unit.image" [alt]="unit.name" loading="lazy"><span class="image-label">{{ unit.type }}</span></div>
                  <div class="featured-content"><div class="featured-location">{{ unit.location }}</div><h3>{{ unit.name }}</h3><div class="featured-bottom"><strong>{{ unit.pricePerNight }} <small>/ noche</small></strong><button (click)="login()">Iniciar sesión →</button></div></div>
                </article>
              </div>
            </section>
            <footer class="public-footer"><div class="footer-brand"><span class="brand-mark">A</span><strong>AndesStay</strong></div><span>Red de alojamientos en Chile · Plataforma de reservas</span><span>© AndesStay</span></footer>
          </section>
        </div>
      </main>
    </div>
  `,
  styles: [`
    :host { display: block; min-height: 100vh; color: #172b4d; }
    * { box-sizing: border-box; }
    .app-shell { display: flex; min-height: 100vh; background: #f7f8fa; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #243247; }
    .sidebar { width: 264px; min-width: 264px; min-height: 100vh; height: 100vh; position: sticky; top: 0; display: flex; flex-direction: column; padding: 24px 18px 18px; background: #fff; border-right: 1px solid #e8edf2; z-index: 5; }
    .brand, .topbar-brand { display: flex; align-items: center; gap: 11px; color: inherit; text-decoration: none; }
    .brand { padding: 0 8px 24px; border-bottom: 1px solid #edf0f3; }
    .brand-mark { display: inline-flex; align-items: center; justify-content: center; width: 39px; height: 39px; border-radius: 13px; background: #0d6b62; color: #fff; font-size: 21px; font-weight: 800; letter-spacing: -1px; box-shadow: 0 5px 12px rgba(13,107,98,.18); flex: 0 0 auto; }
    .brand-copy { display: flex; flex-direction: column; gap: 2px; }
    .brand-copy strong { color: #163b3b; font-size: 19px; letter-spacing: -.6px; line-height: 1.1; }
    .brand-copy small { color: #83919d; font-size: 9px; font-weight: 800; letter-spacing: 1.25px; }
    .account-card { display: flex; align-items: center; gap: 10px; margin: 19px 0 25px; padding: 12px 10px; border: 1px solid #edf0f3; border-radius: 13px; background: #fafbfc; min-width: 0; }
    .account-avatar, .topbar-avatar { display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; flex: 0 0 auto; border-radius: 50%; background: #dff1ed; color: #0d6b62; font-weight: 800; }
    .account-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
    .account-info strong { font-size: 12px; color: #243247; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .account-info small { font-size: 10px; color: #8a96a3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .account-status { width: 8px; height: 8px; background: #20a779; border-radius: 50%; box-shadow: 0 0 0 3px #e4f6ef; }
    .nav-label { padding: 0 10px 9px; color: #9aa5af; font-size: 9px; font-weight: 800; letter-spacing: 1.25px; }
    .nav-label-spaced { margin-top: 22px; }
    .side-nav { display: flex; flex-direction: column; gap: 5px; }
    .side-nav button, .side-nav a { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 43px; padding: 10px 12px; border: 0; border-radius: 10px; background: transparent; color: #657385; font: inherit; font-size: 12px; font-weight: 600; text-align: left; text-decoration: none; cursor: pointer; transition: background .18s ease, color .18s ease; }
    .side-nav button:hover, .side-nav a:hover { background: #f2f7f6; color: #0d6b62; }
    .side-nav button.active { background: #e9f4f1; color: #0d6b62; }
    .nav-icon { display: inline-flex; justify-content: center; width: 19px; color: #80909e; font-size: 17px; line-height: 1; }
    .side-nav .active .nav-icon { color: #0d6b62; }
    .external-mark { color: #a2adb7; font-size: 10px; }
    .sidebar-bottom { margin-top: auto; }
    .sidebar-help { display: flex; align-items: center; gap: 10px; padding: 13px 10px; margin-bottom: 12px; border-radius: 12px; background: #f6f8f9; }
    .help-icon { display: flex; align-items: center; justify-content: center; width: 27px; height: 27px; border-radius: 50%; background: #e5efed; color: #0d6b62; font-weight: 800; }
    .sidebar-help div { display: flex; flex-direction: column; gap: 3px; }
    .sidebar-help strong { color: #425166; font-size: 11px; }
    .sidebar-help small { color: #8b98a5; font-size: 10px; }
    .app-main { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 100vh; }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; min-height: 72px; padding: 13px 38px; border-bottom: 1px solid #e9edf1; background: rgba(255,255,255,.94); }
    .topbar-context { display: flex; align-items: center; gap: 9px; color: #7a8794; font-size: 12px; font-weight: 600; }
    .context-dot { width: 7px; height: 7px; border-radius: 50%; background: #0d8a78; }
    .context-divider { color: #c1c9d0; }
    .topbar-actions { display: flex; align-items: center; gap: 20px; }
    .secure-note { color: #83909d; font-size: 11px; font-weight: 600; }
    .secure-icon { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; margin-right: 5px; border-radius: 50%; background: #e4f4ee; color: #16835f; font-size: 10px; }
    .topbar-user { display: flex; align-items: center; gap: 9px; color: #566477; font-size: 11px; font-weight: 700; }
    .topbar-avatar { width: 31px; height: 31px; font-size: 12px; }
    .topbar-logout { display: inline-flex; align-items: center; justify-content: center; gap: 7px; flex: 0 0 auto; min-height: 36px; padding: 8px 12px; border: 1px solid #f0dede; border-radius: 9px; background: #fff; color: #a34d4d; font: inherit; font-size: 11px; font-weight: 750; white-space: nowrap; cursor: pointer; transition: background .18s ease, border-color .18s ease; }
    .topbar-logout:hover { background: #fff6f5; border-color: #e9caca; }
    .loading-note { color: #748392; font-size: 12px; }
    .page-container { width: 100%; max-width: 1420px; margin: 0 auto; padding: 34px 38px 54px; }
    .page-section { animation: fadeIn .25s ease; }
    @keyframes fadeIn { from { opacity: .65; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
    .page-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 25px; }
    .eyebrow { display: block; margin-bottom: 8px; color: #0d8174; font-size: 9px; font-weight: 800; letter-spacing: 1.5px; }
    .page-heading h1, .catalog-hero h1 { margin: 0; color: #203247; font-size: clamp(27px, 3vw, 36px); line-height: 1.13; letter-spacing: -1.2px; font-weight: 750; }
    .page-heading p, .catalog-hero p { margin: 9px 0 0; color: #788695; font-size: 13px; line-height: 1.65; }
    .role-chip, .secure-pill { display: inline-flex; align-items: center; gap: 7px; padding: 8px 12px; border: 1px solid #dcebe6; border-radius: 30px; background: #f2f8f6; color: #277565; font-size: 10px; font-weight: 800; letter-spacing: .4px; white-space: nowrap; }
    .secure-pill span { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; background: #d9f1e7; }
    .button { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 40px; padding: 10px 17px; border: 1px solid transparent; border-radius: 9px; font: inherit; font-size: 12px; font-weight: 750; text-decoration: none; cursor: pointer; transition: transform .16s ease, box-shadow .16s ease, background .16s ease; }
    .button:hover:not(:disabled) { transform: translateY(-1px); }
    .button:disabled { opacity: .6; cursor: wait; }
    .button-primary { background: #0d6b62; color: #fff; box-shadow: 0 5px 12px rgba(13,107,98,.13); }
    .button-primary:hover:not(:disabled) { background: #09594f; box-shadow: 0 7px 16px rgba(13,107,98,.2); }
    .button-secondary { background: #fff; border-color: #dfe6e9; color: #526274; }
    .button-secondary:hover { background: #f7faf9; }
    .button-light { background: #fff; color: #0d6b62; }
    .button-outline-light { border-color: rgba(255,255,255,.45); background: transparent; color: #fff; }
    .button-quiet { background: transparent; color: #506174; }
    .button-small { min-height: 34px; padding: 8px 13px; font-size: 11px; }
    .button-large { min-height: 47px; padding: 13px 20px; font-size: 12px; }
    .alert { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 18px; padding: 13px 16px; border: 1px solid; border-radius: 10px; font-size: 12px; line-height: 1.5; }
    .alert-symbol { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; flex: 0 0 auto; border-radius: 50%; font-weight: 800; }
    .alert-success { border-color: #cbe9dc; background: #f0faf5; color: #236c50; }
    .alert-success .alert-symbol { background: #d7f1e4; }
    .alert-error { border-color: #f1d5d2; background: #fff5f4; color: #9c4540; }
    .alert-error .alert-symbol { background: #f9dfdc; }
    .hero-section { display: grid; grid-template-columns: minmax(0, 1fr) minmax(340px, .9fr); gap: 35px; align-items: center; padding: 36px; border: 1px solid #e9eeec; border-radius: 20px; background: linear-gradient(115deg, #f2f8f6 0%, #f8faf8 56%, #edf4f1 100%); overflow: hidden; }
    .hero-copy { padding: 7px 0 7px 7px; }
    .hero-eyebrow { color: #0c8072; }
    .hero-copy h1 { margin: 0; color: #203a45; font-size: clamp(34px, 4vw, 53px); line-height: 1.06; letter-spacing: -2.2px; font-weight: 780; }
    .hero-copy h1 em { color: #0d8174; font-style: normal; }
    .hero-copy p { max-width: 510px; margin: 17px 0 22px; color: #687b83; font-size: 14px; line-height: 1.8; }
    .hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
    .hero-assurance { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 23px; color: #7d8b8e; font-size: 10px; }
    .hero-assurance > span:first-child { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; background: #d9eee5; color: #1d8a60; font-weight: 800; }
    .assurance-separator { color: #c2ccca; }
    .hero-photo { position: relative; min-height: 310px; height: 100%; overflow: hidden; border-radius: 15px; background: #d7e4df; }
    .hero-photo:after { position: absolute; inset: 35% 0 0; content: ""; background: linear-gradient(transparent, rgba(12,34,34,.65)); pointer-events: none; }
    .hero-photo img { display: block; width: 100%; height: 100%; min-height: 310px; object-fit: cover; }
    .photo-caption { position: absolute; z-index: 1; right: 22px; bottom: 20px; left: 22px; display: flex; flex-direction: column; gap: 5px; color: #fff; }
    .photo-caption span { font-size: 9px; font-weight: 800; letter-spacing: 1.5px; opacity: .85; }
    .photo-caption strong { font-size: 19px; letter-spacing: -.4px; }
    .trust-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 17px 0 42px; padding: 18px 20px; border: 1px solid #e9edf0; border-radius: 14px; background: #fff; }
    .trust-strip > div { display: flex; align-items: center; gap: 12px; padding: 3px 12px; }
    .trust-strip > div + div { border-left: 1px solid #edf0f2; }
    .trust-icon { display: flex; align-items: center; justify-content: center; width: 37px; height: 37px; flex: 0 0 auto; border-radius: 11px; background: #eff7f4; color: #0d786d; font-size: 19px; }
    .trust-strip p { display: flex; flex-direction: column; gap: 4px; margin: 0; }
    .trust-strip strong { color: #405164; font-size: 11px; }
    .trust-strip small { color: #8995a0; font-size: 10px; }
    .featured-section { margin-top: 34px; }
    .section-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; margin-bottom: 19px; }
    .section-heading h2, .card-heading h2 { margin: 0; color: #26394d; font-size: 21px; line-height: 1.25; letter-spacing: -.55px; }
    .section-heading p, .card-heading p { margin: 6px 0 0; color: #84909b; font-size: 11px; line-height: 1.6; }
    .text-link { border: 0; background: transparent; color: #0d776c; font-size: 11px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .text-link span { margin-left: 5px; }
    .featured-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
    .featured-card, .stay-card { min-width: 0; overflow: hidden; border: 1px solid #e8edf0; border-radius: 14px; background: #fff; transition: transform .18s ease, box-shadow .18s ease; }
    .featured-card:hover, .stay-card:hover { transform: translateY(-3px); box-shadow: 0 12px 28px rgba(29,48,64,.08); }
    .featured-image, .stay-image { position: relative; overflow: hidden; background: #e4ece8; }
    .featured-image { height: 185px; }
    .featured-image img, .stay-image img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform .35s ease; }
    .featured-card:hover img, .stay-card:hover img { transform: scale(1.035); }
    .image-label, .stay-type { position: absolute; top: 13px; left: 13px; padding: 6px 9px; border: 1px solid rgba(255,255,255,.7); border-radius: 20px; background: rgba(255,255,255,.92); color: #3e5960; font-size: 9px; font-weight: 800; }
    .featured-content { padding: 15px 16px 16px; }
    .featured-location, .stay-location { color: #7f8e98; font-size: 10px; font-weight: 650; }
    .featured-content h3 { margin: 7px 0 15px; color: #2a3c4d; font-size: 15px; letter-spacing: -.2px; }
    .featured-bottom { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 12px; border-top: 1px solid #eff2f3; }
    .featured-bottom strong { color: #263b4c; font-size: 12px; }
    .featured-bottom small { color: #89949c; font-size: 9px; font-weight: 500; }
    .featured-bottom button { padding: 0; border: 0; background: transparent; color: #0d776c; font-size: 10px; font-weight: 800; cursor: pointer; }
    .catalog-hero { display: grid; grid-template-columns: 1.05fr .95fr; align-items: center; gap: 25px; min-height: 220px; margin-bottom: 22px; padding: 28px 32px; border-radius: 17px; background: #edf5f2; overflow: hidden; }
    .catalog-hero h1 { font-size: 32px; }
    .catalog-hero p { max-width: 500px; }
    .catalog-hero-image { height: 165px; overflow: hidden; border-radius: 12px; }
    .catalog-hero-image img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .search-panel { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(200px, 1fr) auto; align-items: center; gap: 12px; margin-bottom: 31px; padding: 13px; border: 1px solid #e4e9ec; border-radius: 13px; background: #fff; box-shadow: 0 5px 18px rgba(29,48,64,.035); }
    .search-field { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 4px 12px; }
    .search-field > span { color: #0d8174; font-size: 25px; }
    .search-field div { display: flex; flex-direction: column; flex: 1; min-width: 0; gap: 4px; }
    .search-field small, .filter-field > span { color: #8c98a2; font-size: 8px; font-weight: 800; letter-spacing: 1px; }
    .search-field input, .filter-field select { width: 100%; border: 0; outline: 0; background: transparent; color: #3c4d5c; font: inherit; font-size: 12px; }
    .search-field input::placeholder { color: #a7b0b8; }
    .filter-field { display: flex; flex-direction: column; gap: 6px; padding: 4px 14px; border-left: 1px solid #edf0f2; }
    .filter-field select { padding: 0; cursor: pointer; }
    .search-button { min-width: 100px; }
    .catalog-results-heading { margin-bottom: 17px; }
    .catalog-results-heading h2 { font-size: 19px; }
    .catalog-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 19px; }
    .stay-image { height: 195px; }
    .stay-content { padding: 15px 16px 16px; }
    .stay-location { display: flex; align-items: center; gap: 5px; }
    .stay-location span { color: #0d8174; font-size: 14px; }
    .stay-content h3 { margin: 7px 0 8px; color: #293d50; font-size: 16px; letter-spacing: -.35px; }
    .stay-description { min-height: 54px; margin: 0 0 10px; color: #7a8793; font-size: 10px; line-height: 1.65; }
    .stay-capacity { color: #627483; font-size: 10px; }
    .feature-list { display: flex; flex-wrap: wrap; gap: 5px; margin: 12px 0 15px; }
    .feature-list span { padding: 5px 7px; border-radius: 5px; background: #f2f6f5; color: #64766f; font-size: 8px; font-weight: 650; }
    .stay-footer { display: flex; align-items: center; justify-content: space-between; gap: 9px; padding-top: 13px; border-top: 1px solid #edf0f2; }
    .stay-footer > div { display: flex; flex-direction: column; gap: 3px; }
    .stay-footer strong { color: #263e4c; font-size: 13px; }
    .stay-footer small { color: #89959d; font-size: 9px; }
    .stay-footer .button { min-height: 34px; padding: 8px 12px; font-size: 10px; }
    .empty-state { padding: 48px 20px; border: 1px dashed #d9e2e2; border-radius: 14px; background: #fff; text-align: center; }
    .empty-icon { color: #0d8174; font-size: 32px; }
    .empty-state h3 { margin: 10px 0 6px; color: #304557; font-size: 17px; }
    .empty-state p { margin: 0 0 17px; color: #89949c; font-size: 11px; }
    .surface-card { min-width: 0; padding: 23px; border: 1px solid #e8edf0; border-radius: 14px; background: #fff; box-shadow: 0 4px 14px rgba(29,48,64,.025); }
    .card-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 15px; padding-bottom: 16px; border-bottom: 1px solid #edf0f2; }
    .card-heading h2 { font-size: 17px; }
    .heading-icon { display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 10px; background: #edf6f3; color: #0d776c; font-size: 18px; }
    .stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
    .stat-card { padding: 17px 18px; border: 1px solid #e8edf0; border-radius: 13px; background: #fff; }
    .stat-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #83909b; font-size: 10px; font-weight: 650; }
    .stat-card > strong { display: block; margin-top: 12px; color: #25394b; font-size: 28px; letter-spacing: -.8px; }
    .stat-card > strong.stat-text { font-size: 17px; letter-spacing: -.3px; }
    .stat-card > small { display: block; margin-top: 4px; color: #a0aab2; font-size: 9px; }
    .stat-icon { display: flex; align-items: center; justify-content: center; width: 29px; height: 29px; border-radius: 9px; font-size: 15px; font-weight: 800; }
    .stat-icon.blue { background: #eaf2fb; color: #4c83bc; }
    .stat-icon.green { background: #e6f5ee; color: #32966c; }
    .stat-icon.amber { background: #fff4e3; color: #c68b32; }
    .stat-icon.violet { background: #f0edfb; color: #806ac0; }
    .dashboard-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 17px; margin-bottom: 18px; }
    .profile-details { display: grid; gap: 13px; padding: 17px 0; }
    .profile-details > div { display: flex; flex-direction: column; gap: 4px; }
    .profile-details span, .field-caption { color: #95a0a9; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; }
    .profile-details strong { color: #415265; font-size: 11px; font-weight: 650; }
    .break-word { overflow-wrap: anywhere; }
    .permission-block { padding-top: 13px; border-top: 1px solid #edf0f2; }
    .tag-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
    .soft-tag { padding: 6px 8px; border: 1px solid #e5ece9; border-radius: 6px; background: #f6faf8; color: #62776f; font-size: 9px; }
    .architecture-list { display: grid; gap: 15px; padding-top: 18px; }
    .architecture-list > div { display: flex; align-items: flex-start; gap: 10px; }
    .architecture-bullet { width: 8px; height: 8px; margin-top: 4px; border-radius: 50%; flex: 0 0 auto; }
    .blue-bullet { background: #5c91c8; }.green-bullet { background: #43a57b; }.amber-bullet { background: #d5a04b; }.violet-bullet { background: #8a79c7; }
    .architecture-list p { display: flex; flex-direction: column; gap: 3px; margin: 0; }
    .architecture-list strong { color: #405367; font-size: 11px; }
    .architecture-list small { color: #8a96a0; font-size: 10px; }
    .action-banner { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 23px 25px; border-radius: 14px; background: linear-gradient(110deg, #0d625b, #167e70); color: #fff; }
    .action-banner .eyebrow { color: #b7ded4; }
    .action-banner h2 { margin: 0; font-size: 18px; letter-spacing: -.4px; }
    .action-banner p { margin: 5px 0 0; color: #d2e9e3; font-size: 11px; }
    .action-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
    .booking-layout { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(230px, .75fr); align-items: start; gap: 18px; }
    .booking-form-card { padding: 25px; }
    .booking-form { padding-top: 18px; }
    .form-section-title { display: flex; align-items: center; gap: 10px; margin: 19px 0 14px; color: #405265; font-size: 12px; }
    .form-section-title:first-child { margin-top: 0; }
    .form-section-title span { display: flex; align-items: center; justify-content: center; width: 25px; height: 25px; border-radius: 8px; background: #eaf4f1; color: #0d776c; font-size: 10px; font-weight: 800; }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .form-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; color: #596a79; font-size: 10px; font-weight: 700; }
    .form-field small { color: #9aa4ac; font-weight: 500; }
    .form-field input, .form-field select, .form-field textarea { width: 100%; min-width: 0; padding: 11px 12px; border: 1px solid #dfe6e8; border-radius: 8px; outline: 0; background: #fff; color: #3c4d5c; font: inherit; font-size: 11px; font-weight: 500; transition: border .15s ease, box-shadow .15s ease; }
    .form-field input:focus, .form-field select:focus, .form-field textarea:focus { border-color: #69a99d; box-shadow: 0 0 0 3px rgba(13,129,116,.09); }
    .form-field input::placeholder, .form-field textarea::placeholder { color: #a8b1b8; }
    .form-field textarea { resize: vertical; }
    .full-field { grid-column: 1 / -1; }
    .booking-total { display: flex; align-items: center; justify-content: space-between; gap: 15px; margin-top: 21px; padding: 16px; border: 1px solid #e5ece9; border-radius: 10px; background: #f8fbfa; }
    .booking-total > div:first-child { display: flex; flex-direction: column; gap: 4px; }
    .booking-total .eyebrow { margin-bottom: 1px; font-size: 8px; }
    .booking-total strong { color: #3a4d5c; font-size: 12px; }
    .booking-total small { color: #8d9a9e; font-size: 9px; }
    .total-price { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .total-price strong { color: #0d776c; font-size: 21px; letter-spacing: -.5px; }
    .payment-notice { display: flex; gap: 11px; margin-top: 13px; padding: 13px; border: 1px solid #e7e9d8; border-radius: 9px; background: #fbfbf3; }
    .payment-icon { display: flex; align-items: center; justify-content: center; width: 21px; height: 21px; flex: 0 0 auto; border-radius: 50%; background: #f1efcf; color: #827b39; font-size: 11px; font-weight: 800; }
    .payment-notice strong { color: #68643b; font-size: 10px; }
    .payment-notice p { margin: 4px 0 0; color: #817d5a; font-size: 9px; line-height: 1.6; }
    .form-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 19px; }
    .form-actions > span { color: #98a2aa; font-size: 9px; }
    .booking-aside { display: grid; gap: 13px; }
    .booking-side-card h3 { margin: 0 0 20px; color: #33495a; font-size: 17px; }
    .booking-step { display: flex; align-items: flex-start; gap: 10px; margin-top: 17px; }
    .booking-step > span { display: flex; align-items: center; justify-content: center; width: 25px; height: 25px; flex: 0 0 auto; border-radius: 8px; background: #edf6f3; color: #0d776c; font-size: 10px; font-weight: 800; }
    .booking-step p { display: flex; flex-direction: column; gap: 4px; margin: 0; }
    .booking-step strong { color: #4a5c6b; font-size: 10px; }
    .booking-step small { color: #8b98a1; font-size: 9px; line-height: 1.5; }
    .support-card { padding: 19px; border-radius: 12px; background: #edf5f2; }
    .support-card span { display: block; color: #71877e; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .8px; }
    .support-card strong { display: block; margin-top: 6px; color: #31594f; font-size: 14px; }
    .support-card p { margin: 7px 0 0; color: #71877e; font-size: 10px; line-height: 1.6; }
    .reservation-history { margin-top: 20px; }
    .table-card { padding: 22px; }
    .table-card .section-heading { align-items: center; }
    .table-scroll { width: 100%; overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 10px; }
    .data-table th { padding: 12px 11px; background: #f5f8f8; color: #6c7c88; font-size: 9px; font-weight: 800; white-space: nowrap; }
    .data-table th:first-child { border-radius: 7px 0 0 7px; }
    .data-table th:last-child { border-radius: 0 7px 7px 0; }
    .data-table td { padding: 13px 11px; border-bottom: 1px solid #eef1f2; color: #647381; vertical-align: middle; line-height: 1.5; }
    .data-table tbody tr:hover { background: #fbfcfc; }
    .data-table td strong { color: #405365; }
    .table-id { color: #0d776c !important; font-weight: 800; white-space: nowrap; }
    .status-badge { display: inline-block; padding: 5px 8px; border-radius: 20px; font-size: 8px; font-weight: 800; white-space: nowrap; }
    .table-empty { padding: 28px !important; color: #97a2aa !important; text-align: center; }
    .table-search { display: flex; align-items: center; gap: 7px; min-width: 205px; padding: 9px 11px; border: 1px solid #e2e8eb; border-radius: 8px; color: #0d776c; }
    .table-search input { width: 100%; border: 0; outline: 0; color: #455666; font: inherit; font-size: 10px; }
    .table-actions { display: flex; flex-wrap: wrap; gap: 5px; min-width: 150px; }
    .mini-action { padding: 6px 8px; border: 0; border-radius: 5px; font-size: 8px; font-weight: 800; cursor: pointer; }
    .action-confirm { background: #e5f5ed; color: #267d58; }.action-checkin { background: #e7f2fb; color: #3477ad; }.action-checkout { background: #eeeafb; color: #735eb2; }.action-cancel { background: #fff4e5; color: #a9762d; }.action-delete { background: #fff0ef; color: #b44e48; }
    .live-indicator { display: inline-flex; align-items: center; gap: 7px; color: #74877f; font-size: 9px; font-weight: 700; white-space: nowrap; }
    .live-indicator span { width: 7px; height: 7px; border-radius: 50%; background: #31a477; box-shadow: 0 0 0 3px #e2f4eb; }
    .event-tag { display: inline-block; padding: 5px 7px; border-radius: 5px; background: #edf5f4; color: #34766e; font-size: 8px; font-weight: 800; }
    .compact-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .guest-page { animation: fadeIn .25s ease; }
    .guest-hero { margin-top: 13px; }
    .public-footer { display: flex; align-items: center; justify-content: space-between; gap: 15px; margin-top: 48px; padding: 19px 0 0; border-top: 1px solid #e7ecee; color: #98a3aa; font-size: 9px; }
    .footer-brand { display: flex; align-items: center; gap: 8px; color: #38534f; font-size: 12px; }
    .footer-brand .brand-mark { width: 27px; height: 27px; border-radius: 8px; font-size: 15px; }
    @media (max-width: 1120px) {
      .sidebar { width: 235px; min-width: 235px; }
      .page-container { padding-right: 25px; padding-left: 25px; }
      .topbar { padding-right: 25px; padding-left: 25px; }
      .catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 820px) {
      .app-shell { display: block; }
      .sidebar { position: relative; width: 100%; min-width: 0; height: auto; min-height: 0; padding: 13px 16px; border-right: 0; border-bottom: 1px solid #e8edf2; }
      .brand { padding: 0 3px 12px; border-bottom: 0; }
      .account-card, .sidebar-help, .nav-label, .sidebar-bottom { display: none; }
      .side-nav { display: flex; flex-direction: row; flex-wrap: wrap; gap: 5px; padding-top: 10px; border-top: 1px solid #edf0f3; }
      .side-nav button, .side-nav a { width: auto; min-height: 34px; padding: 8px 10px; font-size: 10px; }
      .nav-icon { width: auto; font-size: 14px; }
      .topbar { min-height: 58px; padding: 10px 18px; }
      .page-container { padding: 23px 18px 38px; }
      .hero-section { grid-template-columns: 1fr; padding: 25px; }
      .hero-photo { min-height: 240px; }
      .hero-photo img { min-height: 240px; max-height: 290px; }
      .dashboard-grid { grid-template-columns: 1fr; }
      .booking-layout { grid-template-columns: 1fr; }
      .booking-aside { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 600px) {
      .topbar { align-items: flex-start; flex-direction: column; gap: 8px; }
      .topbar-actions { width: 100%; justify-content: space-between; flex-wrap: wrap; row-gap: 8px; }
      .secure-note { font-size: 9px; }
      .page-container { padding: 18px 12px 30px; }
      .page-heading { align-items: flex-start; flex-direction: column; gap: 12px; }
      .page-heading h1 { font-size: 28px; }
      .hero-section { gap: 20px; padding: 21px 17px; }
      .hero-copy { padding: 0; }
      .hero-copy h1 { font-size: 36px; }
      .hero-copy p { font-size: 12px; }
      .hero-photo { min-height: 205px; }
      .hero-photo img { min-height: 205px; }
      .trust-strip { grid-template-columns: 1fr; gap: 9px; padding: 14px; margin-bottom: 30px; }
      .trust-strip > div { padding: 5px 2px; }
      .trust-strip > div + div { border-left: 0; border-top: 1px solid #edf0f2; padding-top: 12px; }
      .featured-grid, .catalog-grid { grid-template-columns: 1fr; }
      .featured-image { height: 205px; }
      .catalog-hero { grid-template-columns: 1fr; padding: 22px 18px; }
      .catalog-hero h1 { font-size: 28px; }
      .catalog-hero-image { height: 145px; }
      .search-panel { grid-template-columns: 1fr; gap: 10px; }
      .filter-field { padding: 10px 12px; border-top: 1px solid #edf0f2; border-left: 0; }
      .search-button { width: 100%; }
      .section-heading { align-items: flex-start; flex-direction: column; }
      .stats-grid, .compact-stats { grid-template-columns: 1fr 1fr; }
      .action-banner { align-items: flex-start; flex-direction: column; }
      .action-buttons { width: 100%; }
      .action-buttons .button { flex: 1; }
      .surface-card, .booking-form-card { padding: 17px; }
      .form-grid { grid-template-columns: 1fr; }
      .full-field { grid-column: auto; }
      .booking-aside { grid-template-columns: 1fr; }
      .booking-total { align-items: flex-start; flex-direction: column; }
      .total-price { align-items: flex-start; }
      .form-actions { align-items: stretch; flex-direction: column; }
      .form-actions .button { width: 100%; }
      .table-card { padding: 15px; }
      .table-search { width: 100%; }
      .public-footer { align-items: flex-start; flex-direction: column; }
      .role-chip, .secure-pill { white-space: normal; }
    }
  `]

})
export class App implements OnInit, OnDestroy {
  private authSubscription?: Subscription;
  private streamSubscription?: Subscription;
  private reservationFallbackSubscription?: Subscription;
  private reservationRequest?: Subscription;
  title = 'AndesStay - Gestión de Reservas';
  private apiUrl = `${environment.apiBaseUrl}/reservations`;
  private auditApiUrl = `${environment.apiBaseUrl}/audit`;
  
  currentTab: 'home' | 'catalog' | 'reservations' | 'admin-reservations' | 'audit' = 'home';
  reservations: Reservation[] = [];
  loading = false;
  saving = false;
  errorMessage = '';
  successMessage = '';

  // Filtros
  catalogSearch = '';
  catalogTypeFilter = 'ALL';
  reservationSearch = '';

  // Fecha de hoy en formato YYYY-MM-DD para bloquear fechas pasadas
  todayIso: string = new Date().toISOString().split('T')[0];

  catalogUnits: Unit[] = [
    {
      id: 1,
      name: 'Cabaña Bosque Andino',
      location: 'Valparaíso / Olmué',
      type: 'Cabaña Estándar',
      priceNumeric: 65000,
      pricePerNight: '$65.000 CLP',
      capacity: '2 a 4 personas',
      description: 'Cabaña rodeada de bosque nativo, equipada con cocina completa, calefacción a leña y terraza panorámica.',
      features: ['Wi-Fi Satelital', 'Estacionamiento', 'Calefacción', 'Cocina'],
      image: 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 2,
      name: 'Suite Cumbre de Montaña',
      location: 'Cajón del Maipo',
      type: 'Suite Montaña',
      priceNumeric: 110000,
      pricePerNight: '$110.000 CLP',
      capacity: '2 personas (Exclusiva)',
      description: 'Suite de lujo con chimenea central, jacuzzi privado en terraza y vista directa hacia la cordillera.',
      features: ['Jacuzzi Privado', 'Chimenea', 'Desayuno Incluido', 'Balcón Panorámico'],
      image: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 3,
      name: 'Lodge Familiar Los Coigues',
      location: 'Pucón / Zona Lacustre',
      type: 'Habitación Familiar',
      priceNumeric: 95000,
      pricePerNight: '$95.000 CLP',
      capacity: 'Hasta 5 personas',
      description: 'Amplia habitación familiar con 3 camas grandes, cercana a senderos de trekking y termas naturales.',
      features: ['3 Camas Grandes', 'Zona de Juegos', 'Área de Quincho', 'Pet Friendly'],
      image: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 4,
      name: 'Lodge de Interés Especial Glaciar',
      location: 'Torres del Paine',
      type: 'Lodge de Interés Especial',
      priceNumeric: 140000,
      pricePerNight: '$140.000 CLP',
      capacity: '2 a 3 personas',
      description: 'Unidad especializada para expediciones y turismo aventura, con centro de informaciones y guías locales.',
      features: ['Guía de Trekking', 'Equipamiento Técnico', 'Vista al Glaciar', 'Pensión Completa'],
      image: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 5,
      name: 'Cabaña Mirador del Elqui',
      location: 'Valle del Elqui',
      type: 'Cabaña Estándar',
      priceNumeric: 65000,
      pricePerNight: '$65.000 CLP',
      capacity: '2 a 4 personas',
      description: 'Cabaña con techo panorámico ideal para observación astronómica bajo los cielos más limpios de Chile.',
      features: ['Telescopio Incluido', 'Terraza Privada', 'Piscina Compartida', 'Wi-Fi'],
      image: 'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 6,
      name: 'Suite Lago Llanquihue',
      location: 'Puerto Varas',
      type: 'Suite Montaña',
      priceNumeric: 110000,
      pricePerNight: '$110.000 CLP',
      capacity: '2 personas',
      description: 'Suite boutique frente al lago con vista despejada al Volcán Osorno y tinaja temperada exterior.',
      features: ['Vista al Volcán', 'Tinaja Caliente', 'Desayuno Sureño', 'Calefacción Central'],
      image: 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 7,
      name: 'Hostal Familiar Palafito Sur',
      location: 'Chiloé / Castro',
      type: 'Habitación Familiar',
      priceNumeric: 95000,
      pricePerNight: '$95.000 CLP',
      capacity: 'Hasta 6 personas',
      description: 'Alojamiento tradicional en madera nativa con muelle propio, ideal para familias que recorren la isla.',
      features: ['Muelle Privado', 'Estufa a Pellet', 'Desayuno Incluido', 'Tour Fiordos'],
      image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=85'
    },
    {
      id: 8,
      name: 'Refugio Expedición Atacama',
      location: 'San Pedro de Atacama',
      type: 'Lodge de Interés Especial',
      priceNumeric: 140000,
      pricePerNight: '$140.000 CLP',
      capacity: '2 a 3 personas',
      description: 'Lodge sustentable en adobe diseñado para expediciones al salar, géiseres y lagunas altiplánicas.',
      features: ['Energía Solar', 'Traslado Aeropuerto', 'Excursiones Guiadas', 'Pensión Completa'],
      image: 'https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1000&q=85'
    }
  ];

  auditLogs: AuditLog[] = [];

  newReservation: Reservation = {
    guestName: '', guestEmail: '', guestPhone: '', roomType: 'Cabaña Bosque Andino', checkInDate: '', checkOutDate: '', specialRequests: '', status: 'CREADA'
  };

  constructor(
    public authService: AuthService,
    private http: HttpClient,
    private router: Router,
    private reservationStream: ReservationStreamService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.authSubscription = this.authService.isLoading$.subscribe((isLoading) => {
      if (isLoading) return;
      if (!this.authService.isLoggedIn()) {
        this.stopReservationStreaming();
        return;
      }

      if (this.isAdminUser()) {
        this.loadReservations();
        this.loadAuditLogs();
      } else if (this.isRecepcionistaUser()) {
        this.loadReservations();
      } else if (this.isAuditorUser()) {
        this.currentTab = 'audit';
        this.loadAuditLogs();
      } else {
        this.loadReservations();
      }

      if (!this.isOnlyAuditor()) {
        this.startReservationStreaming();
      } else {
        this.stopReservationStreaming();
      }
      this.cdr.markForCheck();
    });
  }

  private startReservationStreaming(): void {
    // 1. Canal principal: long polling respaldado por eventos Kafka en el BFF.
    if (!this.streamSubscription || this.streamSubscription.closed) {
      this.streamSubscription = this.reservationStream.watch().subscribe({
        next: (version) => {
          console.info('[Streaming] Nueva versión de reservas recibida:', version);
          this.loadReservations(true);
        },
        error: (error) => {
          // El servicio reintenta automáticamente. Este log ayuda al diagnóstico.
          console.error('[Streaming] El canal de reservas terminó con un error:', error);
        }
      });
    }

    // 2. Respaldo: reconcilia la lista cada 30 segundos por HTTP,
    // incluso si Kafka o el canal de long polling dejan de notificar.
    if (!this.reservationFallbackSubscription || this.reservationFallbackSubscription.closed) {
      this.reservationFallbackSubscription = interval(30000).subscribe(() => {
        if (!this.authService.isLoggedIn() || this.isOnlyAuditor()) return;

        console.info('[Sincronización] Ejecutando actualización de respaldo de reservas.');
        this.loadReservations(true);
      });
    }
  }

  private stopReservationStreaming(): void {
    this.streamSubscription?.unsubscribe();
    this.streamSubscription = undefined;

    this.reservationFallbackSubscription?.unsubscribe();
    this.reservationFallbackSubscription = undefined;

    this.reservationRequest?.unsubscribe();
    this.reservationRequest = undefined;
  }

  ngOnDestroy(): void {
    this.authSubscription?.unsubscribe();
    this.stopReservationStreaming();
  }

  get userRoles(): string[] {
    return this.authService.getRoles ? this.authService.getRoles() : [];
  }

  get confirmedCount(): number {
    return this.reservations.filter(r => r.status === 'CONFIRMADA' || r.status === 'EN_ESTADIA').length;
  }

  get pendingCount(): number {
    return this.reservations.filter(r => r.status === 'CREADA').length;
  }

  get rolePermissions(): string[] {
    if (this.isAdminUser()) {
      return ['Gestión de Reservas', 'Eliminar Registros', 'Auditoría Kafka', 'Admin Broker MQ', 'Kafka UI & RabbitMQ UI'];
    }
    if (this.isRecepcionistaUser()) {
      return ['Catálogo y Reservas', 'Confirmar Reservas', 'Check-In / Check-Out', 'Cancelar Estancias'];
    }
    if (this.isAuditorUser()) {
      return ['Solo Lectura', 'Auditoría y Trazabilidad Kafka'];
    }
    return ['Explorar Catálogo', 'Crear Reservas', 'Seguimiento de Estado'];
  }

  get filteredCatalogUnits(): Unit[] {
    const query = this.catalogSearch.trim().toLowerCase();
    return this.catalogUnits.filter(u => {
      const matchesType = this.catalogTypeFilter === 'ALL' || u.type === this.catalogTypeFilter;
      const matchesQuery = !query ||
        u.name.toLowerCase().includes(query) ||
        u.location.toLowerCase().includes(query) ||
        u.description.toLowerCase().includes(query);
      return matchesType && matchesQuery;
    });
  }

  get filteredReservations(): Reservation[] {
    const query = this.reservationSearch.trim().toLowerCase();
    if (!query) return this.reservations;
    return this.reservations.filter(r =>
      (r.guestName && r.guestName.toLowerCase().includes(query)) ||
      (r.status && r.status.toLowerCase().includes(query)) ||
      (r.roomType && r.roomType.toLowerCase().includes(query))
    );
  }

  get selectedNightlyRate(): number {
    const unit = this.catalogUnits.find(u => u.name === this.newReservation.roomType);
    return unit ? unit.priceNumeric : 65000;
  }

  get estimatedNights(): number {
    if (!this.newReservation.checkInDate || !this.newReservation.checkOutDate) return 0;
    const inDate = new Date(this.newReservation.checkInDate + 'T00:00:00');
    const outDate = new Date(this.newReservation.checkOutDate + 'T00:00:00');
    if (isNaN(inDate.getTime()) || isNaN(outDate.getTime())) return 0;
    const diffMs = outDate.getTime() - inDate.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  }

  get estimatedTotal(): number {
    return this.estimatedNights > 0 ? this.estimatedNights * this.selectedNightlyRate : 0;
  }

  formatClp(amount: number): string {
    return '$' + amount.toLocaleString('es-CL') + ' CLP';
  }

  getStatusBadgeStyle(status: string): Record<string, string> {
    switch (status) {
      case 'CREADA':
        return { background: '#e0f2fe', color: '#0369a1' };
      case 'CONFIRMADA':
        return { background: '#dcfce7', color: '#15803d' };
      case 'EN_ESTADIA':
        return { background: '#ede9fe', color: '#6d28d9' };
      case 'CHECKOUT':
        return { background: '#f1f5f9', color: '#475569' };
      case 'CANCELADA':
        return { background: '#fee2e2', color: '#b91c1c' };
      default:
        return { background: '#e2e8f0', color: '#334155' };
    }
  }

  isAdminRoute(): boolean {
    return this.router.url.includes('/admin-mq');
  }

  isAdminUser(): boolean {
    const roles = this.userRoles.map(r => r.toUpperCase());
    return roles.includes('ADMIN');
  }

  isRecepcionistaUser(): boolean {
    const roles = this.userRoles.map(r => r.toUpperCase());
    return roles.includes('RECEPCIONISTA') || roles.includes('OPERADOR');
  }

  isAuditorUser(): boolean {
    const roles = this.userRoles.map(r => r.toUpperCase());
    return roles.includes('AUDITOR');
  }

  canManageReservations(): boolean {
    return this.isAdminUser() || this.isRecepcionistaUser();
  }

  isOnlyAuditor(): boolean {
    return this.isAuditorUser() && !this.isAdminUser() && !this.isRecepcionistaUser();
  }

  canViewAudit(): boolean {
    return this.isAdminUser() || this.isAuditorUser();
  }

  switchTab(tab: 'home' | 'catalog' | 'reservations' | 'admin-reservations' | 'audit'): void {
    if (this.isAdminRoute()) {
      this.router.navigate(['/']);
    }
    this.currentTab = tab;
    this.errorMessage = '';
    this.successMessage = '';
    if (tab === 'audit') {
      this.loadAuditLogs();
    } else if (tab === 'reservations' || tab === 'admin-reservations') {
      this.loadReservations();
    }
  }

  selectUnitForReservation(unitName: string): void {
    this.newReservation.roomType = unitName;
    this.currentTab = 'reservations';
  }

  navigateToMq(): void {
    this.router.navigate(['/admin-mq']);
  }

  login(): void { this.authService.login(); }
  logout(): void {
    this.stopReservationStreaming();
    this.authService.logout();
  }

  private initDefaultAuditLogs(): void {
    const currentUser = this.authService.getActiveAccount()?.username || 'admin_andesstay@projectotest.onmicrosoft.com';
    this.auditLogs = [
      { id: 101, timestamp: '2026-11-17 10:15:22', user: currentUser, action: 'RESERVATION_CREATED', details: 'Evento publicado en exchange de RabbitMQ (routing-key: reservation.created)' },
      { id: 102, timestamp: '2026-11-17 10:20:05', user: currentUser, action: 'STATUS_CONFIRMED', details: 'Validación de inventario OK y cambio de estado a CONFIRMADA' },
      { id: 103, timestamp: '2026-11-17 11:05:40', user: currentUser, action: 'CHECK_IN_PROCESSED', details: 'Huésped recibido en recepción de Cabaña Bosque Andino' }
    ];
  }

  loadAuditLogs(): void {
    this.http.get<any[]>(this.auditApiUrl).subscribe({
      next: (events) => {
        if (events && events.length > 0) {
          this.auditLogs = events.map((e, index) => ({
            id: e.reservationId || (index + 1),
            timestamp: e.timestamp ? e.timestamp.replace('T', ' ').substring(0, 19) : 'Reciente',
            user: e.performedBy || 'Sistema AndesStay',
            action: e.eventType || 'KAFKA_EVENT',
            details: e.details || `Reserva #${e.reservationId ?? 'N/D'} - ${e.guestName ?? ''} (${e.status ?? ''})`
          }));
        } else if (this.auditLogs.length === 0) {
          this.initDefaultAuditLogs();
        }
      },
      error: (err) => {
        console.error('Error al cargar auditoría desde Kafka:', err);
        if (this.auditLogs.length === 0) {
          this.initDefaultAuditLogs();
        }
      }
    });
  }

  refreshAuditLogs(): void {
    this.successMessage = 'Sincronizando eventos en tiempo real desde Kafka (ms-andesstay-audit)...';
    this.loadAuditLogs();
  }

  private addAuditLog(action: string, details: string): void {
    const currentUser = this.authService.getActiveAccount()?.username || 'admin_andesstay@projectotest.onmicrosoft.com';
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    
    const newLog: AuditLog = {
      id: Math.floor(1000 + Math.random() * 9000),
      timestamp: now,
      user: currentUser,
      action: action,
      details: details
    };

    this.auditLogs.unshift(newLog);
  }

  loadReservations(background = false): void {
    // Cancela una lectura anterior para no sobrescribir el estado con datos viejos.
    this.reservationRequest?.unsubscribe();
    if (!background) {
      this.loading = true;
      this.errorMessage = '';
    }
    this.reservationRequest = this.http.get<Reservation[]>(this.apiUrl).subscribe({
      next: (data) => {
        this.reservations = data;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Error al cargar reservas:', err);
        if (!background) {
          this.errorMessage = 'Error al conectar con el backend (' + err.status + ')';
        }
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  submitReservation(): void {
    this.errorMessage = '';
    this.successMessage = '';

    // 1. Validar nombre del huésped
    const guest = this.newReservation.guestName ? this.newReservation.guestName.trim() : '';
    const nameRegex = /^[a-zA-ZÁÉÍÓÚáéíóúÑñÜü\s'-]{3,80}$/;
    if (!nameRegex.test(guest)) {
      this.errorMessage = 'El nombre del huésped debe tener al menos 3 letras y no puede contener números ni símbolos inválidos.';
      return;
    }

    // 2. Validar correo electrónico obligatorio
    const email = this.newReservation.guestEmail ? this.newReservation.guestEmail.trim() : '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email)) {
      this.errorMessage = 'Debes ingresar un correo electrónico válido (ej: cliente@correo.cl).';
      return;
    }

    // 3. Validar teléfono si se ingresa
    const phone = this.newReservation.guestPhone ? this.newReservation.guestPhone.trim() : '';
    if (phone.length > 0) {
      const digitsOnly = phone.replace(/\D/g, '');
      if (digitsOnly.length < 8 || digitsOnly.length > 15) {
        this.errorMessage = 'Si ingresas un teléfono, debe contener entre 8 y 15 dígitos numéricos.';
        return;
      }
    }

    // 4. Validar fechas
    if (!this.newReservation.checkInDate || !this.newReservation.checkOutDate) {
      this.errorMessage = 'Debes ingresar tanto la fecha de Check-In como la de Check-Out.';
      return;
    }

    const checkIn = new Date(this.newReservation.checkInDate + 'T00:00:00');
    const checkOut = new Date(this.newReservation.checkOutDate + 'T00:00:00');
    const today = new Date(this.todayIso + 'T00:00:00');

    if (isNaN(checkIn.getTime()) || isNaN(checkOut.getTime())) {
      this.errorMessage = 'Las fechas ingresadas no son válidas.';
      return;
    }

    if (checkIn < today) {
      this.errorMessage = 'La fecha de Check-In no puede ser anterior al día de hoy.';
      return;
    }

    if (checkOut <= checkIn) {
      this.errorMessage = 'La fecha de Check-Out debe ser posterior a la fecha de Check-In.';
      return;
    }

    const nights = this.estimatedNights;
    if (nights > 30) {
      this.errorMessage = 'La estadía máxima permitida por reserva es de 30 noches.';
      return;
    }

    this.saving = true;
    this.http.post<Reservation>(this.apiUrl, this.newReservation).subscribe({
      next: (created) => {
        this.successMessage = `¡Reserva creada con éxito para ${created.guestName}! (${nights} ${nights === 1 ? 'noche' : 'noches'} - Pago presencial en Check-In). Notificación enviada a RabbitMQ y Kafka.`;
        this.saving = false;
        
        this.addAuditLog('RESERVATION_CREATED', `Reserva #${created.id || 'N/D'} para ${created.guestName} publicada en RabbitMQ y Kafka`);

        this.newReservation = { guestName: '', guestEmail: '', guestPhone: '', roomType: 'Cabaña Bosque Andino', checkInDate: '', checkOutDate: '', specialRequests: '', status: 'CREADA' };
        this.loadReservations();
      },
      error: (err) => {
        console.error('Error al crear reserva:', err);
        this.errorMessage = err.error?.message || 'Error al guardar la reserva (' + err.status + ')';
        this.saving = false;
      }
    });
  }

  changeStatus(id: number | undefined, newStatus: string): void {
    if (!id) return;
    this.errorMessage = '';
    this.successMessage = '';
    this.http.put(`${this.apiUrl}/${id}/status`, { status: newStatus }).subscribe({
      next: () => {
        this.successMessage = `Reserva #${id} actualizada a ${newStatus} correctamente.`;
        
        const actionName = newStatus === 'CONFIRMADA' ? 'STATUS_CONFIRMED' : 'STATUS_UPDATED';
        this.addAuditLog(actionName, `Reserva #${id} cambiada exitosamente a estado ${newStatus}`);

        this.loadReservations();
      },
      error: (err) => {
        console.error('Error al cambiar estado:', err);
        this.errorMessage = err.error?.message || `Error al cambiar estado (${err.status})`;
      }
    });
  }

  deleteReservation(id?: number): void {
    if (!id) return;
    if (!confirm(`¿Estás seguro de eliminar la reserva #${id}?`)) return;
    this.errorMessage = '';
    this.successMessage = '';
    this.http.delete(`${this.apiUrl}/${id}`).subscribe({
      next: () => {
        this.successMessage = `Reserva #${id} eliminada correctamente.`;
        
        this.addAuditLog('RESERVATION_DELETED', `Reserva #${id} eliminada del sistema operativo`);

        this.loadReservations();
      },
      error: (err) => {
        console.error('Error al eliminar reserva:', err);
        this.errorMessage = 'Error al eliminar la reserva (' + err.status + ')';
      }
    });
  }
}