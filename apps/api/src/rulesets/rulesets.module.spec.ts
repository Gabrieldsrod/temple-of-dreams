import { Test } from '@nestjs/testing';
import type { RulesetRegistry } from '@temple-of-dreams/core-engine';
import { RULESET_REGISTRY, RulesetsModule } from './rulesets.module.js';

describe('RulesetsModule', () => {
  it('registers the dnd-2024 ruleset plugin in RulesetRegistry', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RulesetsModule],
    }).compile();

    const registry = moduleRef.get<RulesetRegistry>(RULESET_REGISTRY);

    expect(registry.has('dnd-2024')).toBe(true);
    expect(registry.get('dnd-2024').id).toBe('dnd-2024');
  });
});
