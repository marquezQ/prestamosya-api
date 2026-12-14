// src/modules/superadmin/dto/superadmin-overview-response.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CurrencyBreakdownDto {
  @ApiProperty({ default: 45200.5 })
  BOB: number;

  @ApiProperty({ default: 3500.0 })
  USD: number;
}

export class PlatformUsersSummaryDto {
  @ApiProperty({ default: 12 })
  total: number;

  @ApiProperty({ default: 10 })
  active: number;

  @ApiProperty({ default: 2 })
  inactive: number;
}

export class PlatformClientsSummaryDto {
  @ApiProperty({ default: 240 })
  total: number;

  @ApiProperty({ default: 180 })
  current: number;

  @ApiProperty({ default: 25 })
  delinquent: number;

  @ApiProperty({ default: 35 })
  noLoan: number;
}

export class PlatformLoansSummaryDto {
  @ApiProperty({ default: 210 })
  active: number;

  @ApiProperty({ default: 185 })
  upToDate: number;

  @ApiProperty({ default: 25 })
  delinquent: number;

  @ApiProperty({ default: 11.9 })
  delinquencyRate: number;

  @ApiProperty({ type: CurrencyBreakdownDto })
  capitalDeployed: CurrencyBreakdownDto;
}

export class PlatformMonthlyPaymentsSummaryDto {
  @ApiProperty({ type: CurrencyBreakdownDto })
  totalCashIn: CurrencyBreakdownDto;

  @ApiProperty({ type: CurrencyBreakdownDto })
  interestCollected: CurrencyBreakdownDto;

  @ApiProperty({ type: CurrencyBreakdownDto })
  capitalRecovered: CurrencyBreakdownDto;

  @ApiProperty({ type: CurrencyBreakdownDto })
  netProfit: CurrencyBreakdownDto;
}

export class OverviewPeriodDto {
  @ApiProperty({ default: 2026 })
  year: number;

  @ApiProperty({ default: 12 })
  month: number;
}

export class PlatformOverviewResponseDto {
  @ApiProperty({ type: OverviewPeriodDto })
  period: OverviewPeriodDto;

  @ApiProperty({ type: PlatformUsersSummaryDto })
  users: PlatformUsersSummaryDto;

  @ApiProperty({ type: PlatformClientsSummaryDto })
  clients: PlatformClientsSummaryDto;

  @ApiProperty({ type: PlatformLoansSummaryDto })
  loans: PlatformLoansSummaryDto;

  @ApiProperty({ type: PlatformMonthlyPaymentsSummaryDto })
  paymentsThisMonth: PlatformMonthlyPaymentsSummaryDto;

  @ApiProperty({ default: '2026-12-13T21:55:00.000Z' })
  generatedAt: string;
}

export class OwnerSummaryDto {
  @ApiProperty({ default: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  id: string;

  @ApiProperty({ default: 'Juan Pérez' })
  name: string;

  @ApiProperty({ default: 'jperez' })
  username: string;

  @ApiProperty({ default: true })
  isActive: boolean;
}

export class GlobalClientItemDto {
  @ApiProperty({ default: 'b2c3d4e5-f6a7-8901-bcde-f12345678901' })
  id: string;

  @ApiProperty({ default: 'María Quispe Mamani' })
  fullName: string;

  @ApiProperty({ default: '71234567' })
  phone: string;

  @ApiProperty({ default: '1234567 LP' })
  idNumber: string;

  @ApiPropertyOptional({ default: '70123456' })
  phoneAlt: string | null;

  @ApiPropertyOptional({ default: 'Av. Arce 123, La Paz' })
  address: string | null;

  @ApiProperty({
    default: 'CURRENT',
    enum: ['NO_LOAN', 'CURRENT', 'DELINQUENT'],
  })
  status: string;

  @ApiPropertyOptional({ default: null })
  photoUrl: string | null;

  @ApiProperty({ default: 1 })
  activeLoanCount: number;

  @ApiProperty({ type: OwnerSummaryDto })
  owner: OwnerSummaryDto;

  @ApiProperty({ default: '2026-07-21T00:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ default: '2026-07-21T00:00:00.000Z' })
  updatedAt: Date;
}

export class GlobalLoanClientSummaryDto {
  @ApiProperty({ default: 'b2c3d4e5-f6a7-8901-bcde-f12345678901' })
  id: string;

  @ApiProperty({ default: 'María Quispe Mamani' })
  fullName: string;

  @ApiProperty({ default: '1234567 LP' })
  idNumber: string;

  @ApiProperty({ default: '71234567' })
  phone: string;
}

export class GlobalLoanItemDto {
  @ApiProperty({ default: 'c3d4e5f6-a7b8-9012-cdef-123456789012' })
  id: string;

  @ApiProperty({ default: 'BOB', enum: ['BOB', 'USD'] })
  currency: string;

  @ApiProperty({ default: 'automatic', enum: ['automatic', 'manual'] })
  mode: string;

  @ApiProperty({
    default: 'EQUAL_INSTALLMENTS',
    enum: ['EQUAL_INSTALLMENTS', 'INTEREST_ONLY'],
  })
  scheduleType: string;

  @ApiProperty({ default: 1000 })
  capitalAmount: number;

  @ApiProperty({ default: 10 })
  interestRate: number;

  @ApiPropertyOptional({ default: 'monthly' })
  periodType: string | null;

  @ApiProperty({ default: 3 })
  totalInstallments: number;

  @ApiProperty({ default: 1300 })
  totalAmount: number;

  @ApiProperty({ default: 433.33 })
  totalPaid: number;

  @ApiProperty({ default: 866.67 })
  outstandingBalance: number;

  @ApiProperty({
    default: 'ACTIVE',
    enum: ['ACTIVE', 'COMPLETED', 'DEFAULTED', 'REFINANCED'],
  })
  status: string;

  @ApiProperty({ default: '2026-08-15' })
  startDate: string;

  @ApiProperty({ default: '2026-09-15' })
  firstDueDate: string;

  @ApiProperty({ type: GlobalLoanClientSummaryDto })
  client: GlobalLoanClientSummaryDto;

  @ApiProperty({ type: OwnerSummaryDto })
  owner: OwnerSummaryDto;

  @ApiProperty({ default: '2026-08-15T12:00:00.000Z' })
  createdAt: Date;
}

export class PaginationMetaDto {
  @ApiProperty({ default: 45 })
  total: number;

  @ApiProperty({ default: 1 })
  page: number;

  @ApiProperty({ default: 20 })
  limit: number;

  @ApiProperty({ default: 3 })
  totalPages: number;
}

export class PaginatedGlobalClientsResponseDto {
  @ApiProperty({ type: [GlobalClientItemDto] })
  items: GlobalClientItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}

export class PaginatedGlobalLoansResponseDto {
  @ApiProperty({ type: [GlobalLoanItemDto] })
  items: GlobalLoanItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;
}
