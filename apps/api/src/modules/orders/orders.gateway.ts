import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { MemberRole } from '@restaurant-saas/prisma';
import type { OrderRealtimeEvent } from '@restaurant-saas/shared';
import type { Server, Socket } from 'socket.io';

import { ACCESS_COOKIE } from '../../common/constants/cookies';
import { loadEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../auth/token.service';
import { OrdersEvents } from './orders.events';

type AuthedSocket = Socket & {
  data: {
    userId?: string;
    restaurantId?: string;
    authPromise?: Promise<string | null>;
  };
};

const STAFF_ROLES: MemberRole[] = [
  MemberRole.OWNER,
  MemberRole.MANAGER,
  MemberRole.STAFF,
];

/**
 * Secure backend-managed WebSocket for restaurant order boards.
 * Clients never receive service-role keys; membership is verified server-side.
 */
@WebSocketGateway({
  namespace: '/orders',
  cors: {
    origin: loadEnv().CORS_ORIGINS,
    credentials: true,
  },
})
export class OrdersGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(OrdersGateway.name);
  private readonly env = loadEnv();
  private unsubscribe: (() => void) | null = null;

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
    private readonly events: OrdersEvents,
  ) {}

  afterInit(): void {
    if (!this.env.ORDERS_REALTIME_ENABLED) {
      this.logger.warn('Orders realtime gateway disabled');
      return;
    }
    this.unsubscribe = this.events.subscribe((event) => {
      this.server
        .to(this.roomName(event.restaurantId))
        .emit('order.event', event satisfies OrderRealtimeEvent);
    });
  }

  handleConnection(client: AuthedSocket): void {
    if (!this.env.ORDERS_REALTIME_ENABLED) {
      client.disconnect(true);
      return;
    }
    // Kick off auth immediately; subscribe awaits this to avoid race with async JWT checks.
    client.data.authPromise = this.authenticate(client).then((userId) => {
      if (!userId) {
        client.disconnect(true);
        return null;
      }
      client.data.userId = userId;
      return userId;
    });
  }

  handleDisconnect(_client: AuthedSocket): void {
    // Rooms are cleaned up by socket.io automatically.
  }

  /**
   * Join a restaurant orders room after verifying membership.
   * Cross-tenant attempts are rejected.
   */
  @SubscribeMessage('orders.subscribe')
  async subscribe(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: { restaurantId?: string },
  ): Promise<{ ok: boolean; error?: string; channel?: string }> {
    const restaurantId = body?.restaurantId;
    if (!restaurantId) {
      return { ok: false, error: 'UNAUTHORIZED' };
    }

    const userId =
      client.data.userId ??
      (client.data.authPromise ? await client.data.authPromise : null) ??
      (await this.authenticate(client));
    if (!userId) {
      return { ok: false, error: 'UNAUTHORIZED' };
    }
    client.data.userId = userId;

    const membership = await this.prisma.restaurantMember.findUnique({
      where: {
        restaurantId_userId: { restaurantId, userId },
      },
    });
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const isPlatform =
      user?.role === 'SUPER_ADMIN' || user?.role === 'PLATFORM_SUPPORT';

    if (!isPlatform && (!membership || !STAFF_ROLES.includes(membership.memberRole))) {
      this.logger.warn(
        `Blocked cross-tenant realtime subscribe user=${userId} restaurant=${restaurantId}`,
      );
      return { ok: false, error: 'FORBIDDEN' };
    }

    // Leave any previous restaurant room to avoid cross-tenant leakage.
    for (const room of client.rooms) {
      if (room.startsWith('restaurant:') && room.endsWith(':orders')) {
        await client.leave(room);
      }
    }

    const channel = this.roomName(restaurantId);
    await client.join(channel);
    client.data.restaurantId = restaurantId;
    return { ok: true, channel };
  }

  private roomName(restaurantId: string): string {
    return `restaurant:${restaurantId}:orders`;
  }

  private async authenticate(client: AuthedSocket): Promise<string | null> {
    try {
      const token = this.extractAccessToken(client);
      if (!token) {
        return null;
      }
      const payload = await this.tokens.verifyAccessToken(token);
      const session = await this.prisma.authSession.findUnique({
        where: { id: payload.sid },
      });
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
        return null;
      }
      return payload.sub;
    } catch {
      return null;
    }
  }

  private extractAccessToken(client: AuthedSocket): string | null {
    const cookieHeader = client.handshake.headers.cookie ?? '';
    const match = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${ACCESS_COOKIE}=`));
    if (match) {
      return decodeURIComponent(match.slice(ACCESS_COOKIE.length + 1));
    }
    const auth = client.handshake.auth as { token?: string } | undefined;
    if (auth?.token) {
      return auth.token;
    }
    const header = client.handshake.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      return header.slice('Bearer '.length);
    }
    return null;
  }
}
