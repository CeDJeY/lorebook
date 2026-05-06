import { Global, Module } from '@nestjs/common';
import { LorebookConfigService } from './lorebook.config';

@Global()
@Module({
  providers: [LorebookConfigService],
  exports: [LorebookConfigService],
})
export class ConfigModule {}
