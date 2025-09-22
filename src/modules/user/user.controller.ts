import {
  Controller,
  Patch,
  UseInterceptors,
  UseGuards,
  UploadedFile,
  Req,
  Body,
} from '@nestjs/common';
import { UserService } from './user.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from 'src/common/guard/auth.guard';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import { Request } from 'express';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @UseGuards(AuthGuard)
  @Patch('update-profile')
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: diskStorage({
        destination: './uploads', // thư mục lưu ảnh
        filename: (req, file, cb) => {
          const ext = path.extname(file.originalname);
          const filename = `${uuidv4()}${ext}`; // tạo tên file duy nhất
          cb(null, filename);
        },
      }),
    }),
  )
  async uploadProfile(
    @UploadedFile() avatar: Express.Multer.File,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const userId = req['user'].id;    
    const avatarPath = `/uploads/${avatar.filename}`;
    const updatedUser = await this.userService.uploadProfile(+userId, avatarPath, body);
    return updatedUser;
  }
}
