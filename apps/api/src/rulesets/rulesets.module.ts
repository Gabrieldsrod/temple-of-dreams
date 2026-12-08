import { Module } from '@nestjs/common';
import { RulesetRegistry } from '@temple-of-dreams/core-engine';
import { dnd2024Ruleset } from '@temple-of-dreams/ruleset-dnd2024';

export const RULESET_REGISTRY = Symbol('RULESET_REGISTRY');

@Module({
  providers: [
    {
      provide: RULESET_REGISTRY,
      useFactory: () => {
        const registry = new RulesetRegistry();
        registry.register(dnd2024Ruleset);
        return registry;
      },
    },
  ],
  exports: [RULESET_REGISTRY],
})
export class RulesetsModule {}
