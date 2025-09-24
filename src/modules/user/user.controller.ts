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
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) { }

  @UseGuards(JwtAccessGuard)
  @Patch('update-profile')
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const ext = path.extname(file.originalname);
          const filename = `${uuidv4()}${ext}`;
          cb(null, filename);
        },
      }),
    }),
  )
  async uploadProfile(
    @UploadedFile() avatar: Express.Multer.File, // Check for the uploaded file
    @Body() body: any,
    @Req() req: Request,
  ) {
    const userId = req['user'].sub;

    // Check if the avatar file exists
    let avatarPath: string | null = null;
    if (avatar) {
      avatarPath = `/uploads/${avatar.filename}`;
    }

    const updatedUser = await this.userService.uploadProfile(+userId, avatarPath, body);
    return updatedUser;
  }
}
