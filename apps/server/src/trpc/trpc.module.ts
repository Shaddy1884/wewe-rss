import { Module } from '@nestjs/common';
import { TrpcService } from '@server/trpc/trpc.service';
import { TrpcRouter } from '@server/trpc/trpc.router';
import { CookieKeepAliveService } from '@server/trpc/cookie-keepalive.service';
import { WereadAuthService } from '@server/trpc/weread-auth.service';
import { PrismaModule } from '@server/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [],
  providers: [
    TrpcService,
    TrpcRouter,
    CookieKeepAliveService,
    WereadAuthService,
  ],
  exports: [TrpcService, TrpcRouter],
})
export class TrpcModule {}
