# Super Admin — Registro de Implementación por Fases (`prestamosya-api`)

Documento vivo de referencia que detalla qué hace funcionalmente y cómo se implementó técnicamente cada fase del módulo **Super Admin**, construido bajo el prefijo aislado `/api/superadmin/*` sin modificar ni romper ningún endpoint existente de la app móvil (`prestamosya-mobile`).

> **Rama de desarrollo:** `feat/SuperAdmin`  
> **Última actualización:** `2026-12-13` (Fases 1 a 6 completadas)

---

## Principios y Reglas de Diseño

1. **Zero breaking changes:** los endpoints actuales de los prestamistas (`admin`) permanecen intactos.
2. **Namespace aislado:** todas las rutas exclusivas del dueño de la plataforma viven bajo `/api/superadmin/*` y están protegidas con `@Roles('superadmin')`.
3. **Solo lectura sobre carteras ajenas:** el super admin puede inspeccionar clientes, préstamos, cuotas y garantías de cualquier prestamista, pero **no puede** crear, editar, eliminar, cobrar ni anular operaciones sobre esas carteras.
4. **Sin cartera propia:** el rol `superadmin` es exclusivamente administrativo y de supervisión (si el dueño quiere prestar dinero, usa una cuenta `admin` separada).
5. **Roles activos en v1:** `admin` y `superadmin`. El valor `collector` permanece en el enum de BD sin exponerse en el panel hasta modelar su relación con el tenant.
6. **Swagger separado:** la documentación OpenAPI de los endpoints vive centralizada en `src/modules/superadmin/superadmin.docs.ts`, sin `@ApiBearerAuth()` a nivel de ruta para preservar la herencia del token Bearer en Postman.

---

## Resumen de Progreso

| Fase | Nombre | Estado | Resumen funcional |
|---|---|---|---|
| **Fase 1** | Fundamentos de Autorización y Seguridad de Sesión | ✅ Implementada (commit `b09d847`) | Rol `superadmin`, guard global de roles y expulsión inmediata al desactivar usuarios. |
| **Fase 2** | Gestión de Usuarios (Prestamistas) | ✅ Implementada | Alta, listado, consulta, edición/inhabilitación y reset de contraseña de prestamistas (`admin`). |
| **Fase 3** | Visibilidad de Carteras Ajenas (Solo Lectura) | ✅ Implementada | Consulta de clientes, préstamos, cuotas activas y garantías de cualquier prestamista. |
| **Fase 4** | Estadísticas y Dashboard por Prestamista | ✅ Implementada | Consulta del Home Dashboard, reporte mensual, historial para gráficas y descarga de PDF mensual por `:userId`. |
| **Fase 5** | Vista Global Consolidada | ✅ Implementada | KPIs consolidados de plataforma y búsqueda/listado paginado global de clientes y préstamos con su prestamista dueño. |
| **Fase 6** | Pulido Final | ✅ Implementada | Documentación actualizada en `.agents/` (`API.md`, `ARCHITECTURE.md`, `DATABASE.md`), tests completos y verificación DI + OpenAPI. |

---

## Fase 1 — Fundamentos de Autorización y Seguridad de Sesión

### ¿Qué hace en términos de funcionalidad?

- Incorpora el rol `superadmin` en la base de datos y en la capa de autenticación/autorización.
- Protege las rutas marcadas con `@Roles(...)` para que ningún usuario `admin` (o `collector`) pueda invocar endpoints del panel web (`403 Forbidden`).
- **Expulsión inmediata en tokens activos:** valida en cada petición HTTP si el usuario sigue activo (`isActive = true`) en la base de datos y obtiene su `role` actualizado. Si el super admin inhabilita a un prestamista (`isActive = false`), su token JWT deja de funcionar en el siguiente request (`401 Unauthorized`) sin esperar a que expire.
- Mantiene intactas todas las rutas existentes que no declaran `@Roles(...)`.

### Implementación técnica

- **Base de datos y Prisma:**
  - `prisma/schema.prisma`: agregado `superadmin` al `enum Role`.
  - `prisma/migrations/20261112000000_add_superadmin_role/migration.sql`: `ALTER TYPE "Role" ADD VALUE 'superadmin';`.
- **Autorización por roles:**
  - `src/common/decorators/roles.decorator.ts`: decorator `@Roles(...roles)` con metadata `ROLES_KEY = 'roles'`.
  - `src/common/guards/roles.guard.ts`: `RolesGuard` lee la metadata en handler/clase; si no existe `@Roles()` permite el paso, si existe exige que `request.user` exista y que `user.role` esté incluido (sino lanza `ForbiddenException`).
  - `src/common/guards/roles.guard.spec.ts`: 5 unit tests cubriendo rutas sin `@Roles()`, `superadmin` permitido, `admin`/`collector` bloqueados y `request.user` ausente.
- **Validación de sesión contra BD:**
  - `src/modules/auth/strategies/jwt.strategy.ts`: `validate()` es `async`, consulta `prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, isActive: true, role: true } })`, rechaza con `UnauthorizedException` si no existe o `!user.isActive`, y sobreescribe `role` con el valor fresco de BD.
  - `src/modules/auth/auth.module.ts`: importado `PrismaModule` para la inyección en `JwtStrategy`.
  - `src/modules/auth/interfaces/jwt-payload.interface.ts`: actualizada documentación del campo `role`.
  - `src/modules/auth/strategies/jwt.strategy.spec.ts`: tests actualizados con mock de `PrismaService` cubriendo usuario activo, cambio de rol en BD, usuario inexistente y usuario desactivado.
- **Wiring global:**
  - `src/modules/superadmin/superadmin.module.ts`: creación del módulo base `SuperAdminModule`.
  - `src/app.module.ts`: registrado `RolesGuard` como segundo `APP_GUARD` (después de `JwtAuthGuard`) e importado `SuperAdminModule`.

> **Nota operativa de despliegue:** para promover un usuario existente a super admin en la BD se debe ejecutar SQL controlado (`UPDATE users SET role = 'superadmin' WHERE username = '...';`), evitando correr `prisma/seed.ts` en producción porque el seed sobreescribe hashes de contraseñas.

---

## Fase 2 — Gestión de Usuarios (Prestamistas)

### ¿Qué hace en términos de funcionalidad?

Permite al super admin administrar el ciclo de vida de las cuentas de los prestamistas (`role = 'admin'`):

- **Listar prestamistas:** ver todos los usuarios con rol `admin` (excluye automáticamente cuentas `superadmin` y nunca expone `passwordHash`).
- **Crear prestamista:** dar de alta una cuenta nueva con nombre, username y contraseña inicial (siempre se crea con `role = 'admin'`; rechaza usernames duplicados con `409 Conflict`).
- **Consultar perfil de un prestamista:** obtener los datos de un `admin` específico (`404 Not Found` si no existe o si pertenece a un `superadmin`).
- **Editar / habilitar o inhabilitar prestamista:** actualización parcial de `name` y/o `isActive`. Al pasar `isActive: false`, el usuario queda bloqueado para nuevos logins y expulsado inmediatamente de sesiones activas gracias a la Fase 1.
- **Resetear contraseña:** asignar una nueva contraseña a un prestamista sin necesitar su contraseña actual.

### Endpoints implementados

Todos protegidos con `@Roles('superadmin')` bajo `/api/superadmin/users`:

| Método | Ruta | Descripción | Respuesta |
|---|---|---|---|
| `GET` | `/api/superadmin/users` | Lista todos los usuarios con `role='admin'` | `{ data: UserResponseDto[] }` |
| `POST` | `/api/superadmin/users` | Crea un nuevo prestamista (`role='admin'`) | `201` `{ data: UserResponseDto, message }` |
| `GET` | `/api/superadmin/users/:userId` | Obtiene el perfil de un prestamista | `200` `{ data: UserResponseDto }` |
| `PATCH` | `/api/superadmin/users/:userId` | Actualiza `name` y/o `isActive` (parcial) | `200` `{ data: UserResponseDto, message }` |
| `POST` | `/api/superadmin/users/:userId/reset-password` | Fuerza una nueva contraseña (`minLength: 6`) | `200` `{ message }` |

### Implementación técnica

- **DTOs nuevos en `src/modules/users/dto/`** (separados de los DTOs self-service):
  - `create-user.dto.ts` (`CreateUserDto`): `name` (trim + `@IsNotEmpty` + max 100), `username` (trim + `@IsNotEmpty` + max 50), `password` (`@MinLength(6)`). Usa `default` en `@ApiProperty` para Postman. No acepta `role`.
  - `admin-update-user.dto.ts` (`AdminUpdateUserDto`): `name?` (trim + `@IsNotEmpty` + max 100), `isActive?` (`@IsBoolean`). No permite editar `username`, `role` ni `password`.
  - `reset-password.dto.ts` (`ResetPasswordDto`): `newPassword` (`@MinLength(6)`).
  - `user-response.dto.ts` (`UserResponseDto`): actualizado el enum Swagger a `['admin', 'collector', 'superadmin']`.
- **Lógica de negocio en `UsersService` (`src/modules/users/users.service.ts`):**
  - `findAllUsers()`, `findUserById(userId)`, `createUser(dto)`, `adminUpdateUser(targetUserId, dto)`, `resetUserPassword(targetUserId, dto)`.
  - Uso de `userSelect` explícito para nunca devolver `passwordHash`.
  - Manejo de error Prisma `P2002` → `ConflictException` (`409`) en `createUser`.
  - `adminUpdateUser` evita un `UPDATE` innecesario si no se envía ni `name` ni `isActive`.
  - Hashing con `bcrypt` (12 rounds).
  - `src/modules/users/users.module.ts`: agregado `exports: [UsersService]`.
- **Controlador y documentación:**
  - `src/modules/superadmin/controllers/superadmin-users.controller.ts` (`SuperAdminUsersController`).
  - `src/modules/superadmin/superadmin.docs.ts`: decoradores `ApiSuperAdminFindAllUsersDoc`, `ApiSuperAdminCreateUserDoc`, `ApiSuperAdminFindOneUserDoc`, `ApiSuperAdminUpdateUserDoc`, `ApiSuperAdminResetPasswordDoc`.
  - `src/modules/superadmin/superadmin.module.ts`: importado `UsersModule` y registrado `SuperAdminUsersController`.
- **Tests:**
  - `src/testing/prisma.mock.ts`: agregados `findFirst`, `findMany` y `create` al mock de `user`.
  - `src/modules/users/users.service.spec.ts`: tests unitarios para los 5 métodos administrativos (incluyendo exclusión de `superadmin`, `P2002` → `409`, PATCH parcial/vacío, no fuga de `passwordHash` y `404`).

---

## Fase 3 — Visibilidad de Carteras Ajenas (Solo Lectura)

### ¿Qué hace en términos de funcionalidad?

Permite al super admin entrar a revisar la cartera completa de cualquier prestamista (`admin`) en **modo estrictamente solo lectura**:

- **Clientes del prestamista:** listar todos sus clientes activos (con conteo de préstamos activos y foto) y abrir el perfil completo de cualquier cliente (datos personales, préstamos activos, préstamos históricos y garantías).
- **Préstamos del prestamista:** listar préstamos con los mismos filtros operativos de la app (`?filter=active|up_to_date|overdue|completed` y `?search=` por nombre o CI), consultar el detalle completo de un préstamo (cabecera, cuotas, garantías vinculadas y pagos) y consultar únicamente su cronograma de cuotas activas (`archived = false`).
- **Garantías del prestamista:** ver en una sola vista todas las garantías activas de todos los clientes del prestamista (incluyendo `clientName` para agrupar en el panel y filtro opcional `?clientId=`).
- **Aislamiento de escritura:** no existe ningún endpoint `POST`, `PATCH`, `PUT` ni `DELETE` en este controlador. Todo path `:userId` valida primero que corresponda a un prestamista (`role = 'admin'`), devolviendo `404` si el ID no existe o es `superadmin`.

### Endpoints implementados

Todos `@Get` bajo `/api/superadmin/users/:userId` con `@Roles('superadmin')`:

| Método | Ruta | Descripción | Query params |
|---|---|---|---|
| `GET` | `/api/superadmin/users/:userId/clients` | Lista clientes activos del prestamista | — |
| `GET` | `/api/superadmin/users/:userId/clients/:clientId` | Perfil completo de un cliente del prestamista | — |
| `GET` | `/api/superadmin/users/:userId/loans` | Lista préstamos del prestamista | `filter`, `search` |
| `GET` | `/api/superadmin/users/:userId/loans/:loanId` | Detalle completo de un préstamo | — |
| `GET` | `/api/superadmin/users/:userId/loans/:loanId/installments` | Cuotas activas del préstamo | — |
| `GET` | `/api/superadmin/users/:userId/guarantees` | Todas las garantías del prestamista (con `clientName`) | `clientId` (opcional) |

### Implementación técnica

- **Wiring de módulos (DI):**
  - `src/modules/clients/clients.module.ts`: agregado `exports: [ClientsService]`.
  - `src/modules/loans/loans.module.ts`: agregados `ListLoansUseCase` y `GetLoanDetailUseCase` a `exports`.
  - `src/modules/guarantees/guarantees.module.ts`: ya exportaba `GuaranteesService`.
  - `src/modules/superadmin/superadmin.module.ts`: importados `ClientsModule`, `LoansModule` y `GuaranteesModule`, y registrado `SuperAdminViewsController`.
- **Extensión en Garantías (OCP / DRY):**
  - `src/modules/guarantees/dto/guarantee-response.dto.ts`: agregado `UserGuaranteeResponseDto extends GuaranteeResponseDto` con `clientName: string`.
  - `src/modules/guarantees/guarantees.service.ts`: agregado `findAllByUser(userId, clientId?)` reutilizando `formatGuarantee()`, filtrando `deletedAt: null` en garantía y cliente, ignorando `clientId` vacío/en blanco e incluyendo `client.fullName` como `clientName`.
- **Controlador de solo lectura y Swagger:**
  - `src/modules/superadmin/controllers/superadmin-views.controller.ts` (`SuperAdminViewsController`): todas las rutas pasan por `ensureTargetAdmin(userId)` (`usersService.findUserById(userId)`) antes de delegar en `ClientsService`, `ListLoansUseCase`, `GetLoanDetailUseCase` y `GuaranteesService` pasando el `:userId` del path.
  - `src/modules/superadmin/superadmin.docs.ts`: agregados los 6 decoradores Swagger (`ApiSuperAdminFindUserClientsDoc`, `ApiSuperAdminFindUserClientDetailDoc`, `ApiSuperAdminFindUserLoansDoc`, `ApiSuperAdminFindUserLoanDetailDoc`, `ApiSuperAdminFindUserLoanInstallmentsDoc`, `ApiSuperAdminFindUserGuaranteesDoc`).
- **Tests:**
  - `src/modules/guarantees/guarantees.service.spec.ts`: 2 tests nuevos para `findAllByUser` (mapeo de `clientName`/`imageUrl` y filtro opcional `clientId`).
  - `src/modules/superadmin/controllers/superadmin-views.controller.spec.ts`: 7 tests unitarios verificando validación previa de `:userId`, propagación de `NotFoundException` y delegación correcta de los 6 endpoints.

---

## Fase 4 — Estadísticas y Dashboard por Prestamista

### ¿Qué hace en términos de funcionalidad?

Permite al super admin consultar el estado financiero y operativo completo de cualquier prestamista (`role = 'admin'`) en **modo solo lectura**, utilizando exactamente los mismos cálculos que el prestamista ve en su propia app:

- **Home Dashboard del prestamista:** ver Capital en Calle (separado en `BOB` y `USD`), resumen de préstamos, resumen de clientes y listado priorizado de cuotas vencidas.
- **Reporte mensual completo:** consultar las 5 secciones del balance financiero de cualquier mes (`period`, `incomeBreakdown`, `performanceSummary`, `riskIndicators`, `monthlyBalance`), tomando el mes actual en `America/La_Paz` cuando no se envían `year` ni `month`.
- **Historial mensual para gráficas:** obtener la serie cronológica de los últimos N meses (`1` a `24`, por defecto `6`) con interés cobrado, ganancia neta, tasa de cobranza y cantidad de nuevos préstamos.
- **Descarga de PDF mensual:** generar y descargar el reporte oficial en PDF (`balance-pagos-YYYY-MM.pdf`) correspondiente al prestamista indicado (el encabezado del PDF toma automáticamente el nombre del prestamista consultado).
- **Validación estricta de objetivo:** todos los endpoints validan primero que `:userId` exista y tenga `role = 'admin'` (devolviendo `404` si no existe o es `superadmin`).

### Endpoints implementados

Todos `@Get` bajo `/api/superadmin/users/:userId` con `@Roles('superadmin')`:

| Método | Ruta | Descripción | Query params |
|---|---|---|---|
| `GET` | `/api/superadmin/users/:userId/dashboard` | Home Dashboard del prestamista (`BOB` / `USD`, morosos, resúmenes) | — |
| `GET` | `/api/superadmin/users/:userId/stats/monthly` | Reporte financiero mensual completo (5 secciones) | `year`, `month` (opcionales) |
| `GET` | `/api/superadmin/users/:userId/stats/monthly-history` | Historial cronológico de métricas para gráficas | `months` (1–24, default `6`) |
| `GET` | `/api/superadmin/users/:userId/stats/monthly-pdf` | Descarga binaria del PDF de balance de pagos del mes | `year`, `month` (opcionales) |

### Implementación técnica

- **Wiring de módulos (DI):**
  - `src/modules/stats/stats.module.ts`: agregado `exports: [StatsService]`.
  - `src/modules/dashboard/dashboard.module.ts`: ya exportaba `GetHomeDashboardUseCase`.
  - `src/modules/superadmin/superadmin.module.ts`: importados `DashboardModule` y `StatsModule`, y registrado `SuperAdminStatsController`.
- **Controlador de estadísticas y Swagger:**
  - `src/modules/superadmin/controllers/superadmin-stats.controller.ts` (`SuperAdminStatsController`):
    - Todas las rutas validan primero `:userId` con `ensureTargetAdmin(userId)` (`usersService.findUserById(userId)`) antes de ejecutar consultas o configurar headers HTTP del PDF.
    - Reutiliza el helper privado `resolveYearMonth(query)` basado en `getTodayLaPaz()` para `stats/monthly` y `stats/monthly-pdf` (evitando duplicación).
    - Para el PDF configura `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="balance-pagos-YYYY-MM.pdf"`, `Content-Length` y `Access-Control-Expose-Headers: Content-Disposition`.
  - `src/modules/superadmin/superadmin.docs.ts`: agregados `ApiSuperAdminGetUserDashboardDoc`, `ApiSuperAdminGetUserMonthlyStatsDoc`, `ApiSuperAdminGetUserMonthlyHistoryDoc` y `ApiSuperAdminGetUserMonthlyPdfDoc`.
- **Tests:**
  - `src/modules/superadmin/controllers/superadmin-stats.controller.spec.ts`: 6 tests unitarios cubriendo delegación por `userId`, valores por defecto de fecha (`getTodayLaPaz()`) y `months = 6`, headers de respuesta PDF y aislamiento ante `NotFoundException` (sin disparar consultas ni enviar respuesta PDF).

---

## Fase 5 — Vista Global Consolidada (Toda la Plataforma)

### ¿Qué hace en términos de funcionalidad?

Brinda al super admin una visión unificada de toda la plataforma sin necesidad de entrar prestamista por prestamista:

- **KPIs globales consolidados (`overview`):** resume en una sola respuesta el total de prestamistas (`total`, `active`, `inactive`), clientes (`total`, `current`, `delinquent`, `noLoan`), préstamos (`active`, `upToDate`, `delinquent`, `delinquencyRate`), capital desplegado en calle (`BOB` y `USD` sin mezclar) e ingresos del mes en curso (`totalCashIn`, `interestCollected`, `capitalRecovered`, `netProfit`), agregando exactamente las métricas oficiales de cada prestamista activo.
- **Búsqueda global de clientes (paginada):** permite buscar cualquier cliente de la plataforma por nombre, CI o teléfono (`search`), filtrar por estado (`NO_LOAN`, `CURRENT`, `DELINQUENT`) o por prestamista (`userId`), devolviendo cada cliente con su `activeLoanCount` y los datos del prestamista dueño (`owner`).
- **Listado global de préstamos (paginado):** permite listar préstamos de toda la plataforma con filtros por `status`, `currency` (`BOB`/`USD`), `userId` y búsqueda por nombre/CI del cliente, incluyendo el resumen del cliente y del prestamista dueño (`owner`).
- **Paginación controlada:** ambos listados globales aceptan `?page=1&limit=20` (máximo `100` por página) y devuelven `meta` con `total`, `page`, `limit` y `totalPages`.

### Endpoints implementados

Todos `@Get` bajo `/api/superadmin` con `@Roles('superadmin')`:

| Método | Ruta | Descripción | Query params |
|---|---|---|---|
| `GET` | `/api/superadmin/overview` | KPIs globales consolidados de toda la plataforma | — |
| `GET` | `/api/superadmin/clients` | Búsqueda global paginada de clientes con su dueño | `search`, `status`, `userId`, `page`, `limit` |
| `GET` | `/api/superadmin/loans` | Listado global paginado de préstamos con cliente y dueño | `status`, `userId`, `currency`, `search`, `page`, `limit` |

### Implementación técnica

- **DTOs nuevos en `src/modules/superadmin/dto/`:**
  - `pagination-query.dto.ts` (`PaginationQueryDto`): base reutilizable con `page` (`@Min(1)`, default `1`) y `limit` (`@Min(1)`, `@Max(100)`, default `20`).
  - `search-global-clients.query.dto.ts` (`SearchGlobalClientsQueryDto`): extiende `PaginationQueryDto` con `search` (trimmed), `status` (`@IsIn(['NO_LOAN', 'CURRENT', 'DELINQUENT'])`) y `userId` (trimmed).
  - `list-global-loans.query.dto.ts` (`ListGlobalLoansQueryDto`): extiende `PaginationQueryDto` con `status`, `currency` (`BOB` | `USD`), `userId` y `search`.
  - `superadmin-overview-response.dto.ts`: DTOs tipados para Swagger (`PlatformOverviewResponseDto`, `PaginatedGlobalClientsResponseDto`, `PaginatedGlobalLoansResponseDto`, `OwnerSummaryDto`, `PaginationMetaDto`).
- **Lógica consolidada en `SuperAdminService` (`src/modules/superadmin/superadmin.service.ts`):**
  - `getPlatformOverview()`: consulta todos los usuarios `role='admin'`, contabiliza activos/inactivos y agrega `GetHomeDashboardUseCase.execute(id)` + `StatsService.getMonthlyStats(id, year, month)` sobre prestamistas activos en lotes acotados (`OVERVIEW_BATCH_SIZE = 10`) para proteger el pool de PostgreSQL, redondeando acumulados a 2 decimales sin duplicar ninguna fórmula financiera.
  - `searchClients(query)` y `listAllLoans(query)`: ejecutan consultas paginadas en paralelo (`Promise.all([findMany, count])`), filtrando clientes con `deletedAt: null` y dueños `role='admin'`, formateando `@db.Date` en UTC puro (`YYYY-MM-DD`) y sin exponer `passwordHash`.
- **Controlador, módulo y Swagger:**
  - `src/modules/superadmin/controllers/superadmin-overview.controller.ts` (`SuperAdminOverviewController`).
  - `src/modules/superadmin/superadmin.docs.ts`: agregados `ApiSuperAdminPlatformOverviewDoc`, `ApiSuperAdminSearchGlobalClientsDoc` y `ApiSuperAdminListGlobalLoansDoc` (y limpiado un bloque duplicado previo de Fase 4).
  - `src/modules/superadmin/superadmin.module.ts`: registrado `SuperAdminService` en `providers` y `SuperAdminOverviewController` en `controllers`.
- **Tests:**
  - `src/testing/prisma.mock.ts`: agregado `count` al mock de `client` y `loan`.
  - `src/modules/superadmin/superadmin.service.spec.ts`: 6 tests unitarios cubriendo agregación de overview, 0 prestamistas activos, procesamiento por lotes (>10 usuarios), paginación/filtros de clientes y préstamos, y acotamiento defensivo de `limit <= 100`.
  - `src/modules/superadmin/controllers/superadmin-overview.controller.spec.ts`: 3 tests unitarios de delegación y envelope `{ data }`.

---

## Fase 6 — Pulido Final, Documentación y Verificación Integral

### ¿Qué hace en términos de funcionalidad?

Cierra el desarrollo del rol **Super Admin** dejando alineados el código, la suite de pruebas, el contrato OpenAPI/Postman y la documentación viva del proyecto en `.agents/` para el equipo y futuros agentes:

- **Cobertura completa de tests en los 4 controladores de `superadmin`:** se completaron las pruebas unitarias faltantes en `SuperAdminUsersController` para que los 4 controladores, el servicio global, `UsersService`, `GuaranteesService`, `RolesGuard` y `JwtStrategy` cuenten con cobertura unitaria.
- **Documentación técnica sincronizada:** inventario completo de los **18 endpoints** bajo `/api/superadmin/*` en `.agents/API.md`, estructura del módulo, guardias globales y exportaciones en `.agents/ARCHITECTURE.md`, y enum `Role` + migración `20261112000000_add_superadmin_role` en `.agents/DATABASE.md`.
- **Verificación real de arranque DI y Swagger:** comprobado sobre el build compilado que `AppModule` resuelve todas las dependencias sin errores y que OpenAPI expone las 16 rutas / 18 operaciones de `superadmin` heredando la seguridad Bearer global (sin `security` por ruta, compatible con Postman).

### Implementación técnica

- **Tests agregados:**
  - `src/modules/superadmin/controllers/superadmin-users.controller.spec.ts`: 5 tests unitarios cubriendo `findAll`, `create`, `findOne`, `update` y `resetPassword`.
  - `src/modules/superadmin/controllers/superadmin-auth.controller.spec.ts`: test unitario para `login` del panel web.
- **Aislamiento móvil/web y alta segura en producción (hardening post-Fase 6):**
  - `src/modules/auth/auth.service.ts` y `auth.module.ts`: `login()` rechaza cuentas `superadmin` con `403 Forbidden` (tras verificar credenciales) y expone `loginSuperAdmin()` para el panel web.
  - `src/modules/superadmin/controllers/superadmin-auth.controller.ts`: nuevo endpoint `@Public()` `POST /api/superadmin/auth/login` exclusivo para `role = 'superadmin'` (rechaza `admin` con `403`).
  - `src/main.ts`: excluye también `/api/superadmin/auth/login` del `document.security` global en OpenAPI/Postman.
  - `@Roles('admin')` aplicado a nivel de clase en los 8 controladores exclusivos de la APK (`business-config`, `clients`, `guarantees`, `loans`, `payments`, `dashboard`, `stats`, `notifications`) para impedir que un token `superadmin` registre tokens FCM o cree `business_config`.
  - `scripts/create-superadmin.ts`: script CLI seguro para crear el usuario `superadmin` en producción por SSH (aborta si el `username` ya existe, hashea con bcrypt 12 rounds y nunca toca cuentas `admin`).
- **Documentación `.agents/` actualizada:**
  - `.agents/API.md`: actualizada la nota de `Users`/`Auth` y agregada la sección `## Super Admin (solo rol superadmin)` con los **19 endpoints** (incluyendo `POST /api/superadmin/auth/login`), parámetros, paginación (`limit <= 100`) y reglas de solo lectura.
  - `.agents/ARCHITECTURE.md`: actualizada la estructura de carpetas (`superadmin/`, `common/decorators/`, `common/guards/`, `users/dto/`), el bloque de `APP_GUARD` (`JwtAuthGuard` + `RolesGuard`), los exports de `LoansModule` y las secciones de `guarantees` y `superadmin`.
  - `.agents/DATABASE.md`: agregado `superadmin` en `enum Role` y la migración `20261112000000_add_superadmin_role` en la tabla de migraciones y baseline P3005.
- **Verificación integral final:**
  - ESLint (`--max-warnings=0`): **0 errores, 0 warnings**.
  - `tsc --noEmit` y `nest build`: **0 errores**.
  - `jest`: **27 suites / 253 tests pasando**.
  - Chequeo de DI + Swagger (`SwaggerModule.createDocument`): **16 rutas / 18 operaciones `/api/superadmin/*`**, `per-route security: false`.

---

## Deuda Técnica Documentada (Post-MVP)

- **DT-01:** `POST /api/admin/recalculate-overdue` y `POST /api/notifications/trigger-daily-summary` siguen accesibles para `admin` por compatibilidad (pendiente evaluar restricción a `superadmin`).
- **DT-02:** `ListLoansUseCase` filtra por `createdBy` mientras `GetLoanDetailUseCase` filtra por `client.userId` (equivalente hoy; relevante cuando exista rol cobrador).
- **DT-03:** `reset-password` no invalida tokens JWT ya emitidos (solo `isActive = false` expulsa de inmediato vía `JwtStrategy.validate()`).
- **DT-04:** Rol `collector` presente en BD pero sin relación `ownerId` con su tenant ni exposición en el panel.
- **DT-05:** Bitácora/auditoría de acciones del super admin descartada para v1.

