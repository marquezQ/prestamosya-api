# API.md — prestamosya-api

Inventario completo de endpoints REST del backend.
Prefijo global: `/api`. Documentación interactiva disponible en `/api` (Swagger UI) y especificación JSON disponible en `/api-json` (Postman).

Todas las rutas requieren `Authorization: Bearer <access_token>` excepto las marcadas como públicas.

> [!WARNING]
> **Importación en Postman:** La API define su seguridad de forma global (`document.security` en `main.ts`). **NO usar `@ApiBearerAuth()` en los controladores**, ya que esto obliga a Swagger a colocar el esquema de seguridad a nivel de ruta individual, lo cual rompe la herencia de tokens a nivel de carpeta cuando se importa en Postman.

---

## Auth (público / protegido)

```
POST   /api/auth/login           → { accessToken, user }              [público, rechaza superadmin con 403]
GET    /api/auth/me              → User payload                       [protegido]
POST   /api/auth/logout          → { message }                        [protegido]
```

> Nota: `POST /api/auth/login` es exclusivo para prestamistas en la app móvil (`superadmin` recibe `403`). El panel web utiliza `POST /api/superadmin/auth/login`. Refresh tokens (`/api/auth/refresh`) están planeados para versiones futuras y están fuera del alcance actual.

---

## Users (mi cuenta / self-service)

```
GET    /api/users/me               → UserResponseDto (perfil fresco desde la BD)
PATCH  /api/users/me/password      → { message } (requiere la contraseña actual)
```

> **Separación de responsabilidades:** `auth` = autenticación ("quién soy"); `users` = cuenta del usuario.
> **Decisión:** `PATCH /users/me` (editar nombre propio) no existe. El nombre lo establece el super admin al crear
> la cuenta a petición del cliente y lo edita vía `PATCH /api/superadmin/users/:userId`. El usuario autenticado solo puede
> consultar su perfil (`GET /users/me`) y cambiar su contraseña (`PATCH /users/me/password`).
> Las rutas de administración del super admin viven aisladas bajo `/api/superadmin/users*` (ver sección **Super Admin**).

---

## Business Config

```
GET    /api/business-config        → BusinessConfigResponseDto (auto-crea con defaults si no existe)
PATCH  /api/business-config        → BusinessConfigResponseDto (actualización parcial; solo se persisten los campos enviados)
```

> La configuración es 1:1 con el usuario autenticado. `exchangeRate`/`defaultInterestRate` se exponen como `number` (el backend serializa los Decimal de Prisma como string y los lee como `number`).

---

## Clients

```
GET    /api/clients               → Client[] (cada item incluye activeLoanCount y photoUrl; status = ClientStatus del DB)
POST   /api/clients               → Client (multipart/form-data con imagen opcional 'image')
GET    /api/clients/:id           → ClientProfile { client con photoUrl, activeLoans[], completedLoans[], guarantees[ con imageUrl ] }
PATCH  /api/clients/:id           → Client (multipart/form-data con imagen opcional 'image')
DELETE /api/clients/:id           → 200 OK (soft delete)
```

> **Perfil y Listado de Clientes:**
> - `POST /api/clients` y `PATCH /api/clients/:id` aceptan `multipart/form-data`.
> - El campo de archivo es `image` (**opcional**).
> - Backend procesa con `sharp`, optimiza a WebP (máx 800x800 px) y almacena en Cloudinary bajo la ruta: `photos/{userId}/clients/`.
> - Todas las respuestas (`findAll`, `findOne`, `create`, `update`) retornan el campo `photoUrl: string | null`.
> - Los préstamos del cliente se agrupan en `activeLoans` (`status: ACTIVE`) y `completedLoans` (`COMPLETED` | `DEFAULTED` | `REFINANCED`). Cada garantía incluye su campo `imageUrl: string | null`.

---

## Guarantees

```
POST   /api/guarantees                         → Guarantee con imageUrl (multipart/form-data)
GET    /api/guarantees?clientId=xxx            → Guarantee[] con imageUrl
GET    /api/guarantees/:id                     → Guarantee con imageUrl
PATCH  /api/guarantees/:id                     → Guarantee con imageUrl (multipart/form-data)
DELETE /api/guarantees/:id                     → 200 OK (soft delete; bloqueado si IN_USE)
```

> [!NOTE]
> **Subida de fotos a Cloudinary:**
> - Los endpoints `POST /api/guarantees` y `PATCH /api/guarantees/:id` aceptan `multipart/form-data`.
> - El campo de archivo es `image` (**opcional**).
> - El backend valida la imagen (Formatos: JPG, PNG, WebP, GIF, BMP, TIFF; Tamaño máx: **20 MB**).
> - Redimensiona con `sharp` a máximo **800x800 px** (preservando relación de aspecto) y convierte a formato **WebP**.
> - Almacena en Cloudinary en la carpeta `{user.name}/garantias/` y devuelve la URL directa en `imageUrl`.
>
> ### Cómo probar en Postman:
> 1. En Postman, seleccionar la petición `POST` o `PATCH`.
> 2. En la pestaña **Body**, seleccionar **form-data**.
> 3. Agregar los campos de texto (`clientId`, `type`, `description`, `estimatedValue`).
> 4. Agregar la clave `image`, cambiar el tipo de key de **Text** a **File**, y seleccionar un archivo de imagen.
> 5. Enviar el request. La respuesta devolverá el objeto `Guarantee` con la propiedad `imageUrl` con la URL de Cloudinary (o `null` si no tiene foto).

---

## Loans

```
GET    /api/loans                             → LoanListItem[] (filtrable por status y búsqueda)
POST   /api/loans                             → Loan + Installment[] generadas
GET    /api/loans/:id                         → LoanDetail (con cuotas y pagos)
GET    /api/loans/:id/installments            → Installment[]
POST   /api/loans/:id/guarantees              → LoanGuarantee (vincular garantía)
DELETE /api/loans/:id/guarantees/:guaranteeId → 200 OK (desvincular)
```

> **Listado de Préstamos de la Cartera (`GET /api/loans`):**
> - **Query params opcionales:**
>   - `filter`: `'active'` (default, todos los activos), `'up_to_date'` (al día sin mora), `'overdue'` (en mora con cuotas vencidas), `'completed'` (finalizados o liquidados).
>   - `search`: string para búsqueda insensible por nombre o carnet (CI) del cliente.
> - **Respuesta optimizada:** Cada item incluye el resumen financiero del préstamo, cliente (`id`, `fullName`, `idNumber`, `phone`, `photoUrl`), estado de mora (`isDelinquent`), avance (`paidInstallments`, `totalInstallments`, `overdueInstallmentsCount`) y próxima cuota a vencer (`nextDueDate`).
>
> **Bodies de create/simulate:**
> - El campo `firstDueDate` NO se envía. El body usa `startDate` (fecha de desembolso, YYYY-MM-DD) y el backend calcula la primera cuota como `startDate + 1 período`. `periodType` válido: `daily`, `weekly`, `fortnightly`, `monthly`, `custom`.
> - **Tipo de Cronograma (`scheduleType`)**: Opcional. Acepta `'EQUAL_INSTALLMENTS'` (por defecto: cuotas iguales con capital + interés) o `'INTEREST_ONLY'` (modelo Balloon: solo interés por cuota, capital completo en la última).

---

## Payments

```
GET    /api/payments/dashboard?date=2026-08-20  → { metadata: { targetDate, serverToday }, dueToday[], overdue[], paidToday[] }
POST   /api/payments                            → RegisterPaymentResult (aplica pago FIFO)
POST   /api/payments/settle                     → SettleLoanResult (liquidación anticipada con condonación de interés)
DELETE /api/payments/:id                        → 200 OK (anular pago, requiere { reason } en body)
```

> **Dashboard Dinámico de Pagos:** El parámetro `?date=YYYY-MM-DD` es opcional. Permite navegar por la agenda/carrusel de fechas de la UI. Si se omite, asume la fecha actual del servidor (`serverToday`). Devuelve metadatos con la fecha consultada (`targetDate`) y la fecha real del servidor (`serverToday`). Cada item de las listas `dueToday`, `overdue` y `paidToday` incluye la propiedad `currency` (`'BOB'` | `'USD'`) heredada del préstamo.

### Ejemplos de Body JSON para Postman:

**1. Registrar un pago (`POST /api/payments`)**

```json
{
  "loanId": "a1b2c3d4-e5f6-7890-abcd-1234567890ab",
  "amount": 500.0,
  "method": "cash",
  "paymentDate": "2026-08-19",
  "notes": "Pago entregado en mano"
}
```

> `method` acepta: `"cash"`, `"transfer"`. `paymentDate` formato: `YYYY-MM-DD`.

**2. Liquidar anticipadamente un préstamo (`POST /api/payments/settle`)**

```json
{
  "loanId": "a1b2c3d4-e5f6-7890-abcd-1234567890ab",
  "amount": 1100.00,
  "discount": 100.00,
  "method": "cash",
  "paymentDate": "2026-10-20",
  "notes": "Liquidación anticipada. Interés del mes 3 condonado."
}
```

> **Regla crítica:** `amount + discount` debe igualar exactamente el `outstandingBalance` del préstamo.
> - `amount` = dinero físico real que el cliente entrega.
> - `discount` = interés futuro que el prestamista condona (puede ser `0` si liquida sin descuento).
> - El préstamo siempre pasa a `COMPLETED`. `totalAmount` permanece intacto para estadísticas.
> - `discount` se persiste en `payment.discountAmount` — **no** se suma a la ganancia del mes.

**3. Anular un pago (`DELETE /api/payments/:id`)**

```json
{
  "reason": "Error en el monto digitado"
}
```

> **Nota Swagger / Postman:** Los DTOs tienen decoradores `@ApiProperty` con `default` configurados. Al acceder a `/api` (Swagger UI) o `/api-json` (para importar la colección a Postman), los cuerpos de solicitud se autocompletan con estos valores de ejemplo.


---

## Dashboard

```
GET    /api/dashboard/home       → HomeDashboardResponseDto { capitalEnCalle: { BOB, USD }, loansSummary, clientsSummary, overdueInstallments[], generatedAt }
```

> **Home Dashboard (`GET /api/dashboard/home`):** Retorna en una sola llamada las métricas financieras globales del Home de la app móvil:
> - `capitalEnCalle`: Capital pendiente amortizado desglosado por moneda (`BOB` y `USD`).
> - `loansSummary`: Total de préstamos activos, al día, en mora y porcentaje de morosidad (`delinquencyRate`).
> - `clientsSummary`: Conteo de clientes (total, al día, en mora y sin préstamo activo).
> - `overdueInstallments`: Cuotas vencidas priorizadas por días de atraso (`daysOverdue`), con desglose de cliente, cuota y moneda (`currency`).

---

## Stats

```
GET  /api/stats/monthly?year=2026&month=9   → MonthlyStatsResponseDto
GET  /api/stats/monthly-history?months=6   → MonthlyHistoryItemDto[]
GET  /api/stats/monthly-pdf?year=2026&month=9 → Buffer (binary application/pdf)
```

> **`GET /api/stats/monthly`:** Reporte financiero completo del mes consultado. Incluye 5 secciones:
> - `period`: Metadatos del período (label, fechas, isCurrentMonth).
> - `incomeBreakdown`: Interés cobrado, capital recuperado, efectivo total recibido y condonaciones (`discountsGiven`). Desglosado en `BOB` y `USD`. **La ganancia real es `interestCollected`, no `totalCashIn`** (el capital recuperado no es ganancia, es devolución de inversión).
> - `performanceSummary`: Cuotas vencidas en el mes vs pagadas a tiempo / tarde / en mora / parciales. `collectionRate` (%), `expectedRevenue` vs `actualRevenue` y `revenueEfficiency` (%).
> - `riskIndicators`: Tasa de morosidad actual (`delinquencyRate`), capital principal en riesgo (`capitalAtRisk`), nuevos préstamos y clientes del mes, y préstamos saldados (`completedLoansCount`).
> - `monthlyBalance`: Ganancia neta del mes consultado (`netProfit = interestCollected - discountsGiven`), capital principal desplegado en calle (`capitalDeployed`, exactamente idéntico al Home Dashboard) y retorno sobre capital (`returnOnCapital = netProfit / capitalDeployed * 100`). Todo desglosado en BOB y USD sin mezcla de monedas.
>
> Si `year` y `month` se omiten, devuelve el mes en curso según `America/La_Paz`.

> **`GET /api/stats/monthly-history`:** Historial resumido de los últimos N meses para renderizar gráficas de barras o líneas en el frontend. **El arreglo se entrega en orden cronológico** (índice 0 = mes más antiguo, último índice = mes actual), listo para plotear de izquierda a derecha en el eje X. Cada ítem incluye: `interestCollected`, `netProfit`, `collectionRate` y `newLoansCount`. Opcional: `?months=6` (por defecto 6, máximo 24).

> **`GET /api/stats/monthly-pdf`:** Genera y devuelve el reporte oficial en formato PDF del balance de pagos y ganancias del mes.
> - **Formato**: Hoja Carta (`LETTER`) en orientación horizontal (`Landscape`).
> - **Respuesta**: Stream binario `application/pdf` con header `Content-Disposition: attachment; filename="balance-pagos-YYYY-MM.pdf"`.
> - **CORS**: Header expuesto `Access-Control-Expose-Headers: Content-Disposition` para Next.js y React Native Expo (`expo-file-system`).
> - **Contenido**:
>   - Tabla de 11 columnas con cada transacción de pago del mes (`#`, `Cliente`, `Cap. Crédito`, `Cuota N°/Total`, `F. Venc.`, `F. Pago`, `Cobertura [Completo/Abono Parcial]`, `Tasa/Mod.`, `Pagado`, `A Capital`, `A Interés`).
>   - **Alertas**: Si `F. Pago > F. Venc.`, la fecha se destaca en rojo negrita.
>   - **Cuadro Ejecutivo**: Resumen de ganancias a interés destacadas y comparación con los indicadores mensuales de stats (`interestCollected`, `capitalRecovered`, `totalCashIn`, `newLoansCapital`, `netProfit`).



---

## Notifications

```
GET    /api/notifications                      → NotificationItemDto[] (paginado: ?page=1&limit=20&onlyUnread=false)
GET    /api/notifications/unread-count         → { unreadCount: number }
PATCH  /api/notifications/:id/read             → boolean (true si marcó leída, false si no existía/ya leída)
PATCH  /api/notifications/read-all            → { updatedCount: number }
POST   /api/notifications/device-tokens        → 201 Created (body: { token, platform })
DELETE /api/notifications/device-tokens        → 200 OK (body: { token })
POST   /api/notifications/trigger-daily-summary → DailySummaryResultDto[] (Solo Admin, prueba manual)
```

> **Canal In-App vs Push:**
> - `GET /api/notifications` y `PATCH /read` operan sobre el canal in-app (persistente en la BD).
> - `POST /device-tokens` registra el token de Expo en la tabla `device_tokens` (operación `upsert` por `userId`, `platform` y `token`).
> - `POST /trigger-daily-summary` ejecuta inmediatamente el cálculo del resumen diario de cobros y clientes en mora, entregando in-app y desapachando push a Expo.

---

## Admin

```
POST   /api/admin/recalculate-overdue → forzar recálculo manual del cron de mora
```

### Ejemplo de respuesta (`POST /api/admin/recalculate-overdue`):

> No requiere body en el request.

```json
{
  "data": {
    "processedAt": "2026-08-20T18:45:00.000Z",
    "todayReference": "2026-08-20",
    "updatedInstallmentsCount": 5,
    "markedDelinquentClientsCount": 2,
    "restoredCurrentClientsCount": 1
  },
  "message": "Overdue recalculation completed successfully"
}
```

> **Nota Swagger / Postman:** Al acceder a Swagger UI (`/api`) o importar la colección en Postman (`/api-json`), el endpoint aparece listado bajo la categoría **admin**.

---

## Super Admin (solo rol `superadmin`)

Namespace aislado para el panel web del dueño de la plataforma. Todas las rutas (excepto el login web `@Public()`) están protegidas por `@Roles('superadmin')` (`RolesGuard` global).

> **Reglas clave:**
> - **Login separado:** `POST /api/superadmin/auth/login` (`@Public()`) solo emite tokens para `role = 'superadmin'` (`403` para `admin`). A la inversa, los módulos exclusivos de la APK (`business-config`, `clients`, `guarantees`, `loans`, `payments`, `dashboard`, `stats`, `notifications`) exigen `@Roles('admin')`.
> - El super admin solo gestiona prestamistas con `role = 'admin'` (en v1 no se crean `collector`, ni se consulta/edita a otros `superadmin`).
> - Al pasar `isActive = false`, `JwtStrategy.validate()` consulta la BD en cada request y expulsa al usuario en su siguiente petición (`401`).
> - Las rutas sobre carteras ajenas son **estrictamente de solo lectura** (`@Get` únicamente).

### Autenticación del panel web

```
POST   /api/superadmin/auth/login                   → { accessToken, user } [público, solo role='superadmin']
```

### Gestión de prestamistas

```
GET    /api/superadmin/users                        → UserResponseDto[] (solo role='admin', sin passwordHash)
POST   /api/superadmin/users                        → UserResponseDto (crea role='admin'; 409 si username duplicado)
GET    /api/superadmin/users/:userId                → UserResponseDto (404 si no existe o es superadmin)
PATCH  /api/superadmin/users/:userId                → UserResponseDto (parcial: name?, isActive?)
POST   /api/superadmin/users/:userId/reset-password → { message } (mínimo 6 caracteres, sin pedir contraseña actual)
```

### Visibilidad de carteras ajenas (solo lectura)

```
GET    /api/superadmin/users/:userId/clients                   → Client[] (del prestamista)
GET    /api/superadmin/users/:userId/clients/:clientId         → ClientProfile
GET    /api/superadmin/users/:userId/loans                     → LoanListItem[] (?filter=&search=)
GET    /api/superadmin/users/:userId/loans/:loanId             → LoanDetail
GET    /api/superadmin/users/:userId/loans/:loanId/installments → Installment[] (archived=false)
GET    /api/superadmin/users/:userId/guarantees                → UserGuarantee[] (incluye clientName; opcional ?clientId=)
```

### Estadísticas y Dashboard por prestamista (solo lectura)

```
GET    /api/superadmin/users/:userId/dashboard             → HomeDashboardResponseDto
GET    /api/superadmin/users/:userId/stats/monthly         → MonthlyStatsResponseDto (?year=&month=)
GET    /api/superadmin/users/:userId/stats/monthly-history → MonthlyHistoryItemDto[] (?months=6)
GET    /api/superadmin/users/:userId/stats/monthly-pdf     → Buffer (binary application/pdf; ?year=&month=)
```

### Vista global consolidada (toda la plataforma, paginada)

```
GET    /api/superadmin/overview → PlatformOverviewResponseDto (KPIs globales BOB/USD agregados sin duplicar fórmulas)
GET    /api/superadmin/clients  → { items: GlobalClientItemDto[], meta } (?search=&status=&userId=&page=1&limit=20)
GET    /api/superadmin/loans    → { items: GlobalLoanItemDto[], meta } (?status=&userId=&currency=&search=&page=1&limit=20)
```

> **Paginación global:** `page >= 1` (default `1`) y `limit` entre `1` y `100` (default `20`). `meta` incluye `{ total, page, limit, totalPages }`.

## Formato de respuestas

```typescript
// Éxito
{ data: T, message?: string }

// Error (manejado globalmente por HttpExceptionFilter)
{ statusCode: number, message: string, error: string }
```
