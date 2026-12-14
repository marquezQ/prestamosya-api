import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { GetPaymentDashboardUseCase } from '../loans/application/use-cases/get-payment-dashboard.use-case';
import { RegisterPaymentUseCase } from '../loans/application/use-cases/register-payment.use-case';
import { SettleLoanUseCase } from '../loans/application/use-cases/settle-loan.use-case';
import { VoidPaymentUseCase } from '../loans/application/use-cases/void-payment.use-case';
import { LoanDomainError } from '../loans/domain/errors/loan-domain.errors';
import { QueryPaymentDashboardDto } from './dto/query-payment-dashboard.dto';
import { RegisterPaymentDto } from './dto/register-payment.dto';
import { SettleLoanDto } from './dto/settle-loan.dto';
import { VoidPaymentDto } from './dto/void-payment.dto';
import {
  ApiGetPaymentDashboardDoc,
  ApiRegisterPaymentDoc,
  ApiSettleLoanDoc,
  ApiVoidPaymentDoc,
} from './payments.docs';

@ApiTags('payments')
@Controller('payments')
@Roles('admin')
export class PaymentsController {
  constructor(
    private readonly registerPaymentUseCase: RegisterPaymentUseCase,
    private readonly voidPaymentUseCase: VoidPaymentUseCase,
    private readonly getPaymentDashboardUseCase: GetPaymentDashboardUseCase,
    private readonly settleLoanUseCase: SettleLoanUseCase,
  ) {}

  @Get('dashboard')
  @ApiGetPaymentDashboardDoc()
  async getDashboard(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryPaymentDashboardDto,
  ) {
    const data = await this.getPaymentDashboardUseCase.execute(
      user.sub,
      query.date,
    );
    return { data };
  }

  @Post()
  @ApiRegisterPaymentDoc()
  async register(
    @CurrentUser() user: JwtPayload,
    @Body() dto: RegisterPaymentDto,
  ) {
    try {
      const data = await this.registerPaymentUseCase.execute(user.sub, dto);
      return {
        data,
        message: 'Payment registered successfully',
      };
    } catch (error) {
      if (error instanceof LoanDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Post('settle')
  @ApiSettleLoanDoc()
  async settle(@CurrentUser() user: JwtPayload, @Body() dto: SettleLoanDto) {
    try {
      const data = await this.settleLoanUseCase.execute(user.sub, dto);
      return {
        data,
        message: 'Loan settled successfully',
      };
    } catch (error) {
      if (error instanceof LoanDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiVoidPaymentDoc()
  async void(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: VoidPaymentDto,
  ) {
    try {
      await this.voidPaymentUseCase.execute(user.sub, id, dto.reason);
      return {
        message: 'Payment voided successfully',
      };
    } catch (error) {
      if (error instanceof LoanDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
