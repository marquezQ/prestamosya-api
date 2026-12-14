import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ClientsModule } from '../clients/clients.module';
import { LoansModule } from '../loans/loans.module';
import { GuaranteesModule } from '../guarantees/guarantees.module';
import { DashboardModule } from '../dashboard/dashboard.module';
import { StatsModule } from '../stats/stats.module';
import { SuperAdminAuthController } from './controllers/superadmin-auth.controller';
import { SuperAdminUsersController } from './controllers/superadmin-users.controller';
import { SuperAdminViewsController } from './controllers/superadmin-views.controller';
import { SuperAdminStatsController } from './controllers/superadmin-stats.controller';
import { SuperAdminOverviewController } from './controllers/superadmin-overview.controller';
import { SuperAdminService } from './superadmin.service';

/**
 * Módulo del panel de super administración.
 *
 * Agrupa todos los endpoints bajo /api/superadmin/*.
 * Todos sus controllers aplican @Roles('superadmin') — solo el dueño
 * de la plataforma puede acceder.
 *
 * Los controllers e imports se agregan progresivamente en las siguientes fases:
 *   - Fase 2: SuperAdminUsersController    (gestión de prestamistas)            ✅
 *   - Fase 3: SuperAdminViewsController    (ver carteras ajenas — solo lectura) ✅
 *   - Fase 4: SuperAdminStatsController    (stats y dashboard por prestamista)  ✅
 *   - Fase 5: SuperAdminOverviewController (vista global de plataforma)         ✅
 */
@Module({
  imports: [
    AuthModule,
    UsersModule,
    ClientsModule,
    LoansModule,
    GuaranteesModule,
    DashboardModule,
    StatsModule,
  ],
  controllers: [
    SuperAdminAuthController,
    SuperAdminUsersController,
    SuperAdminViewsController,
    SuperAdminStatsController,
    SuperAdminOverviewController,
  ],
  providers: [SuperAdminService],
})
export class SuperAdminModule {}
