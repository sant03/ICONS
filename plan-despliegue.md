# Plan de Despliegue Ajustado (ICONS V.2)

## Objetivo
Desplegar ICONS sin cambiar su lógica actual, reutilizando lo que ya existe:

- **Frontend:** Angular (una sola base de código)
- **Backend:** Spring Boot (actual)
- **Base de datos:** **MySQL (la misma, sin migración)**
- **Auth:** JWT (actual)
- **Recuperación de contraseña:** **flujo actual por código/OTP** (sin cambios)
- **Almacenamiento/correo:** mantener configuración actual por entorno (sin rediseño)

Plataformas objetivo:
- Web
- Android (APK) con **Capacitor**
- iPhone (IPA) con **Capacitor**
- Escritorio Windows/Mac con **Electron**
- **Backend en Render (nube)**

---

## Principios del plan (sin cambios funcionales)
- **No migrar BD:** se mantiene MySQL + Flyway + migraciones existentes (`V1..V23`).
- **No cambiar OTP/reset:** se mantiene el flujo actual (`request` código → `verify` → `reset`).
- **No cambiar reglas de negocio:** solo empaquetado/configuración de despliegue.
- **Una sola base Angular** para web, móvil y escritorio.

---

## Arquitectura ajustada

```text
┌──────────────────────────────────────────┐
│            Angular (1 codebase)          │
│                                          │
│  Web (browser)                           │
│  Android/iOS (Capacitor WebView)         │
│  Windows/Mac (Electron)                  │
└───────────────────┬──────────────────────┘
                    │ HTTPS (API_URL)
                    ▼
┌──────────────────────────────────────────┐
│        Spring Boot API (Render)          │
│  JWT + Auth + OTP reset (actual)         │
│  Módulos de negocio (actual)             │
└─────────┬───────────────────┬────────────┘
          │                   │
          ▼                   ▼
      MySQL                Storage/Correo
 (administrado,           (config actual por
  sin migración)           entorno: R2/S3-comp.,
                           Resend/SMTP)
```

---

## 1) Backend (Render) — mantener como está

### Qué se mantiene
- Spring Boot + Flyway + JWT + multi-tenant.
- Endpoints actuales (`/api/v1`).
- Reset por código/OTP actual.
- Variables de entorno ya soportadas (`DATABASE_*`, `JWT_SECRET`, `CORS_ORIGINS`, mail, storage).

### Despliegue en Render
- Servicio: **Web Service** (Spring Boot Docker/JAR).
- Puerto interno: `8080`.
- Health check: `/api/v1/actuator/health`.
- Variables de entorno (prod): `SPRING_PROFILES_ACTIVE=prod`, `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `JWT_SECRET`, `CORS_ORIGINS`, `RESEND_API_KEY`/mail, `R2_*` (si aplica).

### Base de datos (sin migración)
- **Usar MySQL administrado** (misma versión compatible, p. ej. MySQL 8).
- **No convertir a PostgreSQL.**
- Nota operativa: Render destaca PostgreSQL administrado; para MySQL se usa un **MySQL administrado externo** (proveedor compatible) o una instancia MySQL gestionada. El backend sigue en Render igualmente.
- Flyway ejecuta migraciones existentes al iniciar.

### Repositorio de imágenes en la nube (S3-compatible)
- **Sí se contempla y se monta en la nube** (no almacenamiento local del servidor).
- Usar un bucket **S3-compatible** (AWS S3 o Cloudflare R2; el backend ya soporta esta configuración en `prod`).
- El backend guarda/sube archivos al bucket y la app consume URLs públicas/configuradas.
- Variables de entorno (prod): `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_PUBLIC_URL`.
- Pasos operativos:
  1. Crear el bucket en el proveedor S3-compatible.
  2. Configurar credenciales y acceso (lectura pública controlada o URL pública/CDN según proveedor).
  3. Cargar variables `R2_*` en Render.
  4. Verificar subida/visualización de imágenes desde web, móvil y desktop.
- Nota de compatibilidad (sin cambiar lógica): el frontend debe resolver imágenes con la URL pública/configurada (no `http://localhost:8080`) para que funcione en clientes empaquetados.

---

## 2) Frontend Web (Angular) — mantener

- Build prod Angular actual.
- Hosting estático (Cloudflare Pages / Netlify / Render Static) o el que se defina.
- La web consume la API HTTPS de Render.
- Sin cambios en OTP/reset.

---

## 3) Móvil Android/iOS — Angular + Capacitor (único cambio de plataforma)

### Enfoque
- Envolver la **misma app Angular** con Capacitor (sin reescribir UI).
- Android e iOS comparten el mismo frontend.

### Pasos de implementación (cuando se ejecute)
1. Instalar Capacitor en `frontend`.
2. `cap init` (appId, appName).
3. `ng build --configuration production`.
4. `npx cap add android` / `npx cap add ios`.
5. `npx cap sync` tras cada build.
6. Android: abrir en Android Studio y generar APK/AAB firmado.
7. iOS: abrir en Xcode y generar IPA/Archive (requiere Mac + cuenta Apple Developer).

### Consideraciones técnicas (necesarias, sin cambiar lógica)
- **API URL configurable por entorno**: la app empaquetada no puede depender de `window.location.hostname:8080`; debe apuntar a la URL HTTPS de Render.
- **CORS:** incluir orígenes de la app web y orígenes Capacitor necesarios.
- **HTTPS obligatorio** en API.
- **Storage/JWT:** validar almacenamiento de sesión/token en WebView (comportamiento actual de auth).
- **Reset OTP:** funciona igual (pantalla/código actual), solo requiere conectividad a API.
- **Permisos móviles:** solo los necesarios (cámara/galería/red si se usan).

### Entregables
- APK (Android) para distribución/pruebas (y AAB para Play Store si se publica).
- IPA (iOS) para TestFlight/App Store (cuando haya entorno Apple).

---

## 4) Escritorio Windows/Mac — Angular + Electron

### Enfoque
- Reutilizar el build Angular dentro de un contenedor Electron.
- Mismo backend Render (sin backend local).

### Pasos de implementación (cuando se ejecute)
1. Agregar Electron al proyecto frontend (shell desktop).
2. Cargar el build Angular en `BrowserWindow`.
3. Configurar API URL de producción (Render HTTPS).
4. Empaquetar con herramienta de build (ej. Electron Builder):
   - Windows: instalador `.exe` (NSIS) / portable.
   - Mac: `.dmg` (requiere firma/notarización para distribución).

### Consideraciones técnicas
- **No usar localhost hardcodeado** para API/storage en build desktop.
- **HTTPS** hacia Render.
- Firma de app (especialmente macOS) para evitar bloqueos del sistema.
- Auto-update opcional (fase posterior, no requerido para primera salida).

---

## 5) Configuración clave (lo único que se debe ajustar para soportar empaquetado)

> Sin cambiar reglas de negocio ni flujos; son ajustes de configuración/compatibilidad.

- **URL de API por environment/build** (web, capacitor, electron) en lugar de host dinámico hardcodeado.
- **Repositorio de imágenes en la nube (S3-compatible)** provisionado y conectado por `R2_*`.
- **Resolución de URLs de imágenes/storage** para que use la URL pública/configurada (no `localhost:8080`) en clientes empaquetados.
- **CORS en backend** para dominios de producción y orígenes de apps empaquetadas.
- **Dominio HTTPS** para backend (Render) y frontend.
- **Secrets** solo en variables de entorno (JWT, DB, mail, storage).

---

## 6) Fases recomendadas (orden seguro)

1. **Fase 1 — Nube base (sin cambio funcional)**
   - MySQL administrado listo.
   - Backend Spring Boot desplegado en Render.
   - Frontend web apuntando a API Render.
   - Validar: login, permisos, OTP/reset, CRUDs, imágenes, ventas/pedidos.

2. **Fase 2 — Android (Capacitor)**
   - Generar APK de prueba.
   - Validar flujos críticos en dispositivo real.

3. **Fase 3 — Escritorio (Electron)**
   - Generar instalador Windows/Mac.
   - Validar mismos flujos críticos.

4. **Fase 4 — iOS (Capacitor)**
   - Build IPA/TestFlight (cuando exista Mac + cuenta Apple).

---

## 7) Criterios de aceptación (definición de “listo”)

- Backend Render responde por HTTPS y pasa health check.
- Web, Android, Electron (y luego iOS) consumen la **misma API**.
- Login/refresh JWT funciona en todas las plataformas.
- **Reset por código/OTP funciona igual** que hoy.
- Repositorio de imágenes en la nube (bucket S3-compatible) configurado y operativo.
- Subida/visualización de imágenes funciona con URL pública/configurada (sin depender de `localhost`).
- No se realizó migración de MySQL ni cambios de esquema/lógica.
- Misma base Angular; solo se agregan contenedores Capacitor/Electron.

---

## Resumen de alcance
- **Incluye:** Capacitor (Android/iOS), Electron (Windows/Mac), backend en Render, MySQL existente, repositorio de imágenes en la nube (S3-compatible/R2 o S3).
- **Excluye:** migración a PostgreSQL, cambio de OTP a enlace token, rediseño funcional, push FCM (opcional futuro).
