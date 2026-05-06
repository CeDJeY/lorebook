import { Module } from '@nestjs/common';
import { AuditModule } from '@/modules/audit';
import { DatasetSetupModule } from '@/modules/dataset-setup';
import { ManifestModule } from '@/modules/manifest';
import { NotesModule } from '@/modules/notes';
import { SearchModule } from '@/modules/search';
import { SkillInstallModule } from '@/modules/skill-install';
import { ConfigModule, EventPublisherModule } from '@/shared/infrastructure';
import { ConfigCommand } from './config.command';
import { StatusCommand } from './status.command';
import { VersionCommand } from './version.command';

/**
 * Root composition module. Imports cross-cutting infrastructure modules
 * once and all feature modules.
 *
 * `status` and `config` live in cli/ rather than a feature module — they're
 * cross-cutting inspection commands, not domain logic.
 */
@Module({
  imports: [
    ConfigModule,
    EventPublisherModule,
    ManifestModule,
    DatasetSetupModule,
    SearchModule,
    AuditModule,
    NotesModule,
    SkillInstallModule,
  ],
  providers: [VersionCommand, StatusCommand, ConfigCommand],
})
export class AppModule {}
