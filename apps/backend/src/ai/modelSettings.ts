import { createHash } from 'node:crypto';
import {
  AI_ACTIVITIES,
  isAgentModels,
  isModelChoice,
  isSameModel,
  type AgentModels,
  type AiSettingsChange,
  type AiSettingsView,
  type ModelChoice,
} from '@office/shared';
import type { Ai } from './ai.ts';
import { parseSettings, readSettings, type AiSettings } from './settings.ts';
import type { SettingsStore } from './settingsFile.ts';

interface ModelSettingsOptions {
  ai: Pick<Ai, 'settings' | 'choose' | 'list'>;
  store: SettingsStore;
  /** An employee who is there now. */
  isEmployee: (agentId: string) => boolean;
  /** Called after every change, once it is saved and counts. */
  onChange: () => void;
}

export type SettingsRefusal =
  'outdated' | 'not_found' | 'not_available' | 'model_unavailable';

/** The checked change, or undefined if anything is wrong or extra. */
export function readSettingsChange(
  value: unknown,
): AiSettingsChange | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { version, ...change } = value as Record<string, unknown>;
  if (typeof version !== 'string') return undefined;
  if ('defaultModel' in change) {
    const { defaultModel, ...others } = change;
    return isModelChoice(defaultModel) && Object.keys(others).length === 0
      ? { version, defaultModel }
      : undefined;
  }
  const { agentId, model, activities, ...others } = change;
  const own = { ...(model !== undefined && { model }), activities };
  return typeof agentId === 'string' &&
    Object.keys(others).length === 0 &&
    isAgentModels(own)
    ? { version, agentId, ...own }
    : undefined;
}

const choiceOf = (settings: AiSettings, id: string): ModelChoice => {
  const { provider = '', name = '' } = settings.models[id] ?? {};
  return { provider, model: name };
};

/** What the CEO has chosen for one employee, by the names of the models. */
function modelsOf(settings: AiSettings, agentId: string): AgentModels {
  const model = settings.agents[agentId];
  const activities = settings.activities[agentId] ?? {};
  return {
    ...(model !== undefined && { model: choiceOf(settings, model) }),
    activities: Object.fromEntries(
      AI_ACTIVITIES.flatMap((activity) => {
        const id = activities[activity];
        return id === undefined ? [] : [[activity, choiceOf(settings, id)]];
      }),
    ),
  };
}

/** The entry for a model, which is added if it is used for the first time. */
function entryFor(
  models: Record<string, AiSettings['models'][string]>,
  { provider, model }: ModelChoice,
): string {
  const known = Object.entries(models).find(
    ([, one]) => one.provider === provider && one.name === model,
  );
  if (known) return known[0];
  const words = model.toLowerCase().replaceAll(/[^a-z\d]+/g, '-');
  const base = `m-${words}`.slice(0, 30).replace(/-+$/, '');
  let id = base;
  for (let number = 2; Object.hasOwn(models, id); number++) {
    id = `${base}-${String(number)}`;
  }
  models[id] = { provider, name: model };
  return id;
}

/**
 * The CEO's choice of models, kept in the settings file. Employees and
 * providers stay as they are: this only says which model answers for whom.
 * Nothing is downloaded, and a model that isn't there can't be chosen.
 */
export function createModelSettings({
  ai,
  store,
  isEmployee,
  onChange,
}: ModelSettingsOptions) {
  /** What counts now. Another text was written by somebody else. */
  let known = store.read();
  let damaged = false;
  try {
    parseSettings(known);
  } catch {
    damaged = true;
  }
  const versionOf = (text: string | undefined) =>
    createHash('sha256')
      .update(text ?? '')
      .digest('hex')
      .slice(0, 16);

  function problemNow(): AiSettingsView['problem'] {
    if (damaged) return 'damaged';
    try {
      return store.read() === known ? undefined : 'changed_outside';
    } catch {
      return 'changed_outside';
    }
  }

  /** Asked now, because models can be added and removed at any time. */
  async function canUse({ provider, model }: ModelChoice): Promise<boolean> {
    const providers = await ai.list();
    return providers.some(
      (one) =>
        one.id === provider &&
        // Anything else needs the CEO's consent first, which comes with P24.
        one.local &&
        one.models.some(({ name }) => name === model),
    );
  }

  async function view(): Promise<AiSettingsView> {
    const providers = await ai.list();
    const settings = ai.settings();
    const problem = problemNow();
    const agentIds = new Set([
      ...Object.keys(settings.agents),
      ...Object.keys(settings.activities),
    ]);
    return {
      version: versionOf(known),
      enabled: settings.enabled,
      ...(problem && { problem }),
      defaultModel: choiceOf(settings, settings.defaultModel),
      agents: Object.fromEntries(
        [...agentIds].map((id) => [id, modelsOf(settings, id)]),
      ),
      providers,
    };
  }

  /** The settings with this change in them. */
  function changed(settings: AiSettings, change: AiSettingsChange): AiSettings {
    const models = { ...settings.models };
    if ('defaultModel' in change) {
      const defaultModel = entryFor(models, change.defaultModel);
      return { ...settings, models, defaultModel };
    }
    const { agentId, model, activities: wanted } = change;
    const agents: Record<string, string> = { ...settings.agents };
    const activities = Object.fromEntries(
      Object.entries(settings.activities).filter(([id]) => id !== agentId),
    );
    delete agents[agentId];
    if (model) agents[agentId] = entryFor(models, model);
    const own = Object.fromEntries(
      Object.entries(wanted).map(([activity, choice]) => [
        activity,
        entryFor(models, choice),
      ]),
    );
    if (Object.keys(own).length > 0) activities[agentId] = own;
    return { ...settings, models, agents, activities };
  }

  return {
    view,
    canUse,

    /**
     * Saves it, and then it counts. Only what is new has to be installed, so
     * that the rest can be changed while a provider doesn't answer.
     */
    async change(
      change: AiSettingsChange,
    ): Promise<AiSettingsView | SettingsRefusal> {
      if ('agentId' in change && !isEmployee(change.agentId)) {
        return 'not_found';
      }
      const before = ai.settings();
      const [wanted, present] =
        'defaultModel' in change
          ? [[change.defaultModel], [choiceOf(before, before.defaultModel)]]
          : [change, modelsOf(before, change.agentId)].map((one) => [
              one.model,
              ...Object.values(one.activities),
            ]);
      for (const choice of wanted ?? []) {
        if (!choice || present?.some((one) => isSameModel(one, choice))) {
          continue;
        }
        if (!(await canUse(choice))) return 'model_unavailable';
      }
      // From here on nothing waits, so no other change can come between.
      if (problemNow()) return 'not_available';
      if (versionOf(known) !== change.version) return 'outdated';
      // Read again, so that only settings that would also start are saved.
      const next = readSettings(changed(ai.settings(), change));
      const text = `${JSON.stringify(next, null, 2)}\n`;
      store.write(text);
      known = text;
      ai.choose(next);
      onChange();
      return view();
    },
  };
}

export type ModelSettingsControl = ReturnType<typeof createModelSettings>;
