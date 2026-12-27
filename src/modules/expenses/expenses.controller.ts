import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { ExpensesService } from './expenses.service';
import {
  CreateCategoryDto,
  CreateOtherExpenseDto,
  CreateRawExpenseDto,
  UpdateCategoryDto,
  UpdateOtherExpenseDto,
  UpdateRawExpenseDto,
} from './expenses.dto';

@ApiTags('expenses')
@ApiBearerAuth()
@Roles(Role.partner, Role.accountant) // technician: forbidden (financial data)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @ApiOperation({ summary: 'نظرة شاملة: تصنيفات + خامات + مصروفات أخرى + إجماليات' })
  overview() {
    return this.expenses.overview();
  }

  @Get('categories')
  listCategories() {
    return this.expenses.listCategories();
  }

  @Post('categories')
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.expenses.createCategory(dto);
  }

  @Patch('categories/:id')
  updateCategory(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.expenses.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  deleteCategory(@Param('id') id: string) {
    return this.expenses.deleteCategory(id);
  }

  @Get('raw')
  listRaw() {
    return this.expenses.listRaw();
  }

  @Post('raw')
  createRaw(@Body() dto: CreateRawExpenseDto) {
    return this.expenses.createRaw(dto);
  }

  @Patch('raw/:id')
  updateRaw(@Param('id') id: string, @Body() dto: UpdateRawExpenseDto) {
    return this.expenses.updateRaw(id, dto);
  }

  @Delete('raw/:id')
  deleteRaw(@Param('id') id: string) {
    return this.expenses.deleteRaw(id);
  }

  @Get('other')
  listOther() {
    return this.expenses.listOther();
  }

  @Post('other')
  createOther(@Body() dto: CreateOtherExpenseDto) {
    return this.expenses.createOther(dto);
  }

  @Patch('other/:id')
  updateOther(@Param('id') id: string, @Body() dto: UpdateOtherExpenseDto) {
    return this.expenses.updateOther(id, dto);
  }

  @Delete('other/:id')
  deleteOther(@Param('id') id: string) {
    return this.expenses.deleteOther(id);
  }
}
