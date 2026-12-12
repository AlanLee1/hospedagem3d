import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { CreateCheckoutHandoff, type CheckoutLinkDto } from '../../../application/create-checkout-handoff.js';
import { parseHandoffBody } from './handoff.body.js';

@Controller('v1/resorts')
export class HandoffController {
  constructor(@Inject(CreateCheckoutHandoff) private readonly createHandoff: CreateCheckoutHandoff) {}

  @Post(':slug/handoff')
  @HttpCode(201)
  create(@Param('slug') slug: string, @Body() body: unknown): Promise<CheckoutLinkDto> {
    return this.createHandoff.execute(slug, parseHandoffBody(body));
  }
}
