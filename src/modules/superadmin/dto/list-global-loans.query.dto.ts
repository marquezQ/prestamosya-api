// src/modules/superadmin/dto/list-global-loans.query.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from './pagination-query.dto';

export type LoanStatusFilter =
  | 'ACTIVE'
  | 'COMPLETED'
  | 'DEFAULTED'
  | 'REFINANCED';

export type CurrencyFilter = 'BOB' | 'USD';

/**
 * Query DTO para listado paginado global de préstamos de toda la plataforma.
 */
export class ListGlobalLoansQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrar por estado del préstamo',
    enum: ['ACTIVE', 'COMPLETED', 'DEFAULTED', 'REFINANCED'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['ACTIVE', 'COMPLETED', 'DEFAULTED', 'REFINANCED'])
  status?: LoanStatusFilter;

  @ApiPropertyOptional({
    description: 'Filtrar por UUID del prestamista dueño de la cartera',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por moneda del préstamo',
    enum: ['BOB', 'USD'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['BOB', 'USD'])
  currency?: CurrencyFilter;

  @ApiPropertyOptional({
    description: 'Búsqueda por nombre o carnet (CI) del cliente',
    default: 'Quispe',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  search?: string;
}
