import { Module } from '@nestjs/common';
import { InstallSkillUseCase } from './application/install-skill.use-case';
import { InstallSkillCommand } from './presentation/commands/install-skill.command';

// Owns:
//   - `lore install-skill` — copies the bundled `skill/` directory to
//     `~/.claude/skills/lorebook/` (or --target). Pure filesystem; no RAGFlow.
@Module({
  providers: [InstallSkillUseCase, InstallSkillCommand],
  exports: [InstallSkillUseCase],
})
export class SkillInstallModule {}
