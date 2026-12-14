// src/modules/superadmin/dto/search-global-clients.query.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from './pagination-query.dto';

export type ClientStatusFilter = 'NO_LOAN' | 'CURRENT' | 'DELINQUENT';

/**
 * Query DTO para búsqueda paginada global de clientes across todos los prestamistas.
 */
export class SearchGlobalClientsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Búsqueda por nombre completo, carnet (CI) o teléfono',
    default: 'Quispe',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Filtrar por estado de cartera del cliente',
    enum: ['NO_LOAN', 'CURRENT', 'DELINQUENT'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['NO_LOAN', 'CURRENT', 'DELINQUENT'])
  status?: ClientStatusFilter;

  @ApiPropertyOptional({
    description: 'Filtrar por UUID de un prestamista específico',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  userId?: string;
}
