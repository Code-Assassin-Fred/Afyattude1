import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RequestWithActor } from '../../common/request-context.js';
import { AuthGuard } from '../identity/auth.guard.js';
import { ActionRegistryService } from './action-registry.service.js';

@Controller('v1/actions')
@UseGuards(AuthGuard)
export class ActionsController {
  constructor(
    @Inject(ActionRegistryService) private readonly registry: ActionRegistryService,
  ) {}

  @Get()
  listActions(@Req() req: RequestWithActor) {
    return {
      actions: this.registry.listActionsForActor(req.actor!.role),
    };
  }

  @Post(':object_type/:action')
  @HttpCode(200)
  executeAction(
    @Req() req: RequestWithActor,
    @Param('object_type') objectType: string,
    @Param('action') action: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.registry.execute(req.actor!, objectType, action, body ?? {});
  }
}
