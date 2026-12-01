import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, type PlatformUserDto } from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CreatePlatformUserDto, UpdatePlatformUserDto } from './dto/platform.dto';
import { PlatformUsersService } from './platform-users.service';

@ApiTags('platform-users')
@ApiCookieAuth()
@Roles(UserRole.SUPER_ADMIN)
@Controller('platform/users')
export class PlatformUsersController {
  constructor(private readonly users: PlatformUsersService) {}

  @Get()
  @ApiOperation({ summary: 'List platform administrator accounts' })
  list(): Promise<PlatformUserDto[]> {
    return this.users.list();
  }

  @Post()
  @ApiOperation({ summary: 'Create a platform administrator' })
  create(
    @Body() body: CreatePlatformUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PlatformUserDto> {
    return this.users.create(body, user);
  }

  @Patch(':userId')
  @ApiOperation({ summary: 'Update / activate / deactivate a platform administrator' })
  update(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: UpdatePlatformUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PlatformUserDto> {
    return this.users.update(userId, body, user);
  }
}
