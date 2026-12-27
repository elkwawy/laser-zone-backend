import {
  Body,
  Controller,
  Delete,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../auth/roles.decorator';
import { FilesService } from './files.service';

/**
 * Images/files on Cloudflare R2.
 * Any signed-in user (partner/accountant/technician) may upload;
 * only a partner may delete.
 */
@ApiTags('files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'رفع صورة أو ملف على Cloudflare R2' })
  upload(
    @UploadedFile() file: Express.Multer.File,
    @Body('folder') folder?: string,
  ) {
    return this.files.upload(file, folder || 'uploads');
  }

  @Roles('partner')
  @Delete()
  @ApiOperation({ summary: 'حذف ملف من R2 (شريك فقط)' })
  remove(@Query('key') key: string) {
    return this.files.remove(key);
  }
}
