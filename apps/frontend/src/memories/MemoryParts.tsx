import type { Audience, Memory, MemoryOrigin } from '@office/shared';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson, GROUPS } from '../people/roster.ts';

/** Everyone who may use it, in words. */
export function AudienceText({ audience }: { audience: Audience }) {
  const { t, locale } = useI18n();
  const nameOf = (id: string) => findPerson(id, locale)?.name ?? id;
  switch (audience.type) {
    case 'private':
      return nameOf(audience.agentId);
    case 'everyone':
      return t.memories.audiences.everyone;
    case 'selected':
      return [
        ...audience.departmentIds.map(
          (id) => GROUPS[locale].find((one) => one.id === id)?.name ?? id,
        ),
        ...audience.agentIds.map(nameOf),
      ].join(', ');
  }
}

/** Says who has suggested it, from what, and what is not right about it. */
export function MemoryOriginText({
  suggested,
}: {
  suggested: MemoryOrigin & Partial<Memory['suggested']>;
}) {
  const { t, locale } = useI18n();
  const { agentId, source, model, simulated, edited, automatic } = suggested;
  const name = findPerson(agentId, locale)?.name ?? agentId;
  return [
    t.memories.suggestedBy(
      name,
      model,
      source.type === 'task' && source.taskId === null
        ? 'deleted'
        : source.type,
    ),
    ...(edited ? [t.memories.edited] : []),
    ...(automatic ? [t.memories.automatic] : []),
    ...(simulated ? [`${t.chat.simulated}.`] : []),
  ].join(' ');
}
