import { Global, Module } from '@nestjs/common';

import { TenantAccessService } from './tenant-access.service';
import { TenantGuard } from './tenant.guard';

@Global()
@Module({
  providers: [TenantAccessService, TenantGuard],
  exports: [TenantAccessService, TenantGuard],
})
export class TenancyModule {}
