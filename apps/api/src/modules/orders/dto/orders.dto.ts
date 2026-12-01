import { createZodDto } from 'nestjs-zod';
import { placeOrderSchema, updateOrderStatusSchema } from '@restaurant-saas/shared';

export class PlaceOrderDto extends createZodDto(placeOrderSchema) {}
export class UpdateOrderStatusDto extends createZodDto(updateOrderStatusSchema) {}
