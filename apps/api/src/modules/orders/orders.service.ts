import { createHash, randomBytes } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@restaurant-saas/prisma';
import {
  ORDER_STATUS_TRANSITIONS,
  type OrderDto,
  type PlaceOrderInput,
  type UpdateOrderStatusInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OffersService } from '../offers/offers.service';
import type { OrderSessionPayload } from './order-session.service';
import { OrdersEvents } from './orders.events';
import { toOrderDto, toOrderRealtimeEvent } from './orders.mapper';

const orderInclude = {
  table: { select: { code: true } },
  items: { orderBy: { createdAt: 'asc' as const } },
} as const;

/**
 * Customer place-order + admin status transitions with server-side pricing.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: OrdersEvents,
    private readonly offers: OffersService,
  ) {}

  async placeOrder(
    session: OrderSessionPayload,
    input: PlaceOrderInput,
  ): Promise<OrderDto> {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: {
        slug: input.restaurantSlug,
        deletedAt: null,
        isActive: true,
      },
    });
    if (!restaurant || restaurant.id !== session.restaurantId) {
      throw new BadRequestException({
        code: 'ORDER_RESTAURANT_MISMATCH',
        message: 'Order session does not match this restaurant',
      });
    }

    // Re-validate QR/table binding from the signed session — never trust client ids.
    const qr = await this.prisma.qrToken.findFirst({
      where: {
        id: session.qrTokenId,
        restaurantId: session.restaurantId,
        tableId: session.tableId,
        status: 'ACTIVE',
      },
      include: {
        table: true,
      },
    });
    if (!qr || qr.table.deletedAt || !qr.table.isActive) {
      throw new BadRequestException({
        code: 'ORDER_SESSION_TABLE_INVALID',
        message: 'Table QR session is no longer valid',
      });
    }

    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          restaurantId: session.restaurantId,
          tableId: session.tableId,
          qrTokenId: session.qrTokenId,
          lines: input.lines,
          notes: input.notes ?? null,
          customerName: input.customerName ?? null,
          offerId: input.offerId ?? null,
        }),
      )
      .digest('hex');

    const existingKey = await this.prisma.idempotencyKey.findUnique({
      where: {
        restaurantId_key: {
          restaurantId: session.restaurantId,
          key: input.idempotencyKey,
        },
      },
    });
    if (existingKey) {
      if (existingKey.requestHash !== requestHash) {
        throw new BadRequestException({
          code: 'IDEMPOTENCY_KEY_REUSE',
          message: 'Idempotency key was reused with a different payload',
        });
      }
      return existingKey.responseBody as unknown as OrderDto;
    }

    const productIds = [...new Set(input.lines.map((line) => line.productId))];
    const products = await this.prisma.product.findMany({
      where: {
        id: { in: productIds },
        restaurantId: session.restaurantId,
        deletedAt: null,
      },
      include: {
        category: { select: { isActive: true, deletedAt: true } },
      },
    });
    const byId = new Map(products.map((product) => [product.id, product]));

    const pricedLines: Array<{
      productId: string;
      quantity: number;
      nameSnapshotI18n: Prisma.InputJsonValue;
      unitPriceMinor: number;
      lineTotalMinor: number;
    }> = [];

    for (const line of input.lines) {
      const product = byId.get(line.productId);
      if (!product || product.category.deletedAt || !product.category.isActive) {
        throw new BadRequestException({
          code: 'PRODUCT_UNAVAILABLE',
          message: `Product ${line.productId} is not available`,
        });
      }
      if (!product.isAvailable) {
        throw new BadRequestException({
          code: 'PRODUCT_UNAVAILABLE',
          message: `Product is not available`,
        });
      }
      const unitPriceMinor = product.priceMinor;
      pricedLines.push({
        productId: product.id,
        quantity: line.quantity,
        nameSnapshotI18n: product.nameI18n as Prisma.InputJsonValue,
        unitPriceMinor,
        lineTotalMinor: unitPriceMinor * line.quantity,
      });
    }

    const subtotalMinor = pricedLines.reduce(
      (sum, line) => sum + line.lineTotalMinor,
      0,
    );
    let discountMinor = 0;
    let offerId: string | null = null;
    if (input.offerId) {
      const applied = await this.offers.resolveOrderDiscount({
        restaurantId: session.restaurantId,
        offerId: input.offerId,
        subtotalMinor,
        lines: pricedLines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          lineTotalMinor: line.lineTotalMinor,
        })),
      });
      discountMinor = applied.discountMinor;
      offerId = applied.offerId;
    }
    const totalMinor = Math.max(0, subtotalMinor - discountMinor);
    const publicCode = await this.nextPublicCode(session.restaurantId);
    const trackingToken = randomBytes(24).toString('hex');

    const created = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          restaurantId: session.restaurantId,
          tableId: session.tableId,
          qrTokenId: session.qrTokenId,
          publicCode,
          trackingToken,
          status: OrderStatus.PENDING,
          customerName: input.customerName,
          notes: input.notes,
          currency: restaurant.currency,
          subtotalMinor,
          discountMinor,
          totalMinor,
          offerId,
          items: {
            create: pricedLines.map((line) => ({
              restaurantId: session.restaurantId,
              productId: line.productId,
              nameSnapshotI18n: line.nameSnapshotI18n,
              unitPriceMinor: line.unitPriceMinor,
              quantity: line.quantity,
              lineTotalMinor: line.lineTotalMinor,
            })),
          },
          events: {
            create: {
              restaurantId: session.restaurantId,
              fromStatus: null,
              toStatus: OrderStatus.PENDING,
              note: 'Order placed',
            },
          },
        },
        include: orderInclude,
      });

      const dto = toOrderDto(order);
      await tx.idempotencyKey.create({
        data: {
          restaurantId: session.restaurantId,
          key: input.idempotencyKey,
          requestHash,
          responseBody: dto as unknown as Prisma.InputJsonValue,
          statusCode: 201,
        },
      });
      return order;
    });

    const dto = toOrderDto(created);
    this.events.emit(toOrderRealtimeEvent(created, 'order.created'));
    return dto;
  }

  async getByTrackingToken(trackingToken: string): Promise<OrderDto> {
    const order = await this.prisma.order.findUnique({
      where: { trackingToken },
      include: orderInclude,
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Order not found',
      });
    }
    return toOrderDto(order);
  }

  async listForRestaurant(
    restaurantId: string,
    options?: { status?: OrderStatus },
  ): Promise<OrderDto[]> {
    const rows = await this.prisma.order.findMany({
      where: {
        restaurantId,
        ...(options?.status ? { status: options.status } : {}),
      },
      include: orderInclude,
      orderBy: { placedAt: 'desc' },
      take: 100,
    });
    return rows.map(toOrderDto);
  }

  async getForRestaurant(restaurantId: string, orderId: string): Promise<OrderDto> {
    const order = await this.requireOrder(restaurantId, orderId);
    return toOrderDto(order);
  }

  /**
   * Customer self-cancel via opaque tracking token.
   * Allowed only while the kitchen has not accepted the order yet.
   */
  async cancelByTrackingToken(
    trackingToken: string,
    note?: string,
  ): Promise<OrderDto> {
    const order = await this.prisma.order.findFirst({
      where: { trackingToken },
      include: orderInclude,
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Order not found',
      });
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException({
        code: 'ORDER_CANCEL_NOT_ALLOWED',
        message:
          'This order can only be cancelled before the restaurant accepts it. Ask staff for changes after acceptance.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelReason: note ?? 'Cancelled by customer',
          canceledAt: new Date(),
        },
        include: orderInclude,
      });
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          restaurantId: order.restaurantId,
          fromStatus: order.status,
          toStatus: OrderStatus.CANCELLED,
          actorUserId: null,
          note: note ?? 'Cancelled by customer',
        },
      });
      return row;
    });

    const dto = toOrderDto(updated);
    this.events.emit(toOrderRealtimeEvent(updated, 'order.updated'));
    return dto;
  }

  async updateStatus(
    restaurantId: string,
    orderId: string,
    input: UpdateOrderStatusInput,
    actor: AuthenticatedUser,
  ): Promise<OrderDto> {
    const order = await this.requireOrder(restaurantId, orderId);
    const allowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(input.status)) {
      throw new BadRequestException({
        code: 'ORDER_STATUS_INVALID',
        message: `Cannot transition from ${order.status} to ${input.status}`,
      });
    }

    const stamp: Prisma.OrderUpdateInput = {
      status: input.status,
      cancelReason: input.note,
    };
    if (input.status === OrderStatus.ACCEPTED) {
      stamp.acceptedAt = new Date();
    }
    if (input.status === OrderStatus.READY) {
      stamp.readyAt = new Date();
    }
    if (input.status === OrderStatus.COMPLETED) {
      stamp.completedAt = new Date();
    }
    if (input.status === OrderStatus.REJECTED) {
      stamp.rejectedAt = new Date();
    }
    if (input.status === OrderStatus.CANCELLED) {
      stamp.canceledAt = new Date();
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.order.update({
        where: { id: orderId },
        data: stamp,
        include: orderInclude,
      });
      await tx.orderStatusEvent.create({
        data: {
          orderId,
          restaurantId,
          fromStatus: order.status,
          toStatus: input.status,
          actorUserId: actor.id,
          note: input.note,
        },
      });
      return row;
    });

    const dto = toOrderDto(updated);
    this.events.emit(toOrderRealtimeEvent(updated, 'order.updated'));
    return dto;
  }

  private async requireOrder(restaurantId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, restaurantId },
      include: orderInclude,
    });
    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Order not found',
      });
    }
    return order;
  }

  private async nextPublicCode(restaurantId: string): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const clash = await this.prisma.order.findUnique({
        where: {
          restaurantId_publicCode: { restaurantId, publicCode: code },
        },
        select: { id: true },
      });
      if (!clash) {
        return code;
      }
    }
    return randomBytes(3).toString('hex').toUpperCase();
  }
}
