import {
  readersOf,
  type FileAccess,
  type FileDetails,
  type OfficeFile,
} from '@office/shared';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';

/** Everyone who may read it, in words. */
export function Readers({
  file,
  access,
}: {
  file: Pick<FileDetails, 'area' | 'agentId'>;
  access: FileAccess;
}) {
  const { t, locale } = useI18n();
  const names = readersOf(file, access).map(({ agentId, needsApproval }) => {
    const name = findPerson(agentId, locale)?.name ?? agentId;
    return needsApproval ? t.files.withApproval(name) : name;
  });
  return names.length === 0
    ? t.files.onlyYou
    : [t.files.youToo, ...names].join(', ');
}

/** Says that an AI has written it, and what is not right about it. */
export function Origin({ file }: { file: OfficeFile }) {
  const { t } = useI18n();
  const { generated } = file;
  if (!generated) return t.files.addedByYou;
  const { model, simulated, complete } = generated;
  return [
    model ? t.tasks.writtenBy(model) : t.files.byAi,
    ...(complete ? [] : [`${t.tasks.partialResult}.`]),
    ...(simulated ? [`${t.chat.simulated}.`] : []),
  ].join(' ');
}
