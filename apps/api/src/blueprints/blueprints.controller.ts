import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { BlueprintsService } from './blueprints.service.js';

@Controller('blueprints')
export class BlueprintsController {
  constructor(private readonly blueprintsService: BlueprintsService) {}

  @Get()
  listBlueprints() {
    return this.blueprintsService.listBlueprints();
  }

  @Get(':id')
  getBlueprintById(@Param('id', ParseUUIDPipe) id: string) {
    return this.blueprintsService.getBlueprintById(id);
  }
}
