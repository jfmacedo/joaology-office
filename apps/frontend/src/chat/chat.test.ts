import {
  INITIAL_TEAM,
  type AiStatus,
  type ChatEvent,
  type ChatTurn,
  type Conversation,
  type TurnState,
} from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { findPerson } from '../people/roster.ts';
import {
  askAgent,
  changeConversation,
  loadConversation,
  type ChatFailure,
} from '../services/chat.ts';
import { AnswerText } from './AnswerText.tsx';
import { ChatPanel } from './ChatPanel.tsx';
import { chatOf, createChatStore, type Chat } from './chatStore.ts';

vi.mock('../services/chat.ts');

const CHOICE = {
  provider: 'local',
  service: 'Ollama',
  local: true,
  model: 'some-model:4b',
  simulated: false,
};
const READY = {
  ...CHOICE,
  status: 'ready',
  version: '1',
} satisfies AiStatus;
const turnOf = (state: TurnState, answer = '', id = 1): ChatTurn => ({
  id,
  question: `Question ${id}`,
  answer,
  state,
});
const withTurns = (
  turns: ChatTurn[] = [],
  ai: AiStatus = READY,
  readFrom = 0,
): Conversation => ({ turns, readFrom, ai });

describe('chat store', () => {
  const ID = 'agent-01';
  const question = {
    agentId: ID,
    text: 'Question 1',
    language: 'en-GB',
    csrfToken: 'token',
  } as const;
  let send: (event: ChatEvent) => void;
  let end: (failure?: ChatFailure) => void;

  beforeEach(() => {
    vi.mocked(loadConversation).mockResolvedValue(withTurns());
    vi.mocked(changeConversation).mockResolvedValue(undefined);
    vi.mocked(askAgent).mockImplementation((_question, onEvent) => {
      send = onEvent;
      return new Promise((resolve) => {
        end = resolve;
      });
    });
  });
  afterEach(() => vi.resetAllMocks());

  async function open() {
    const store = createChatStore();
    await store.load(ID);
    return { store, chat: () => chatOf(store.getState(), ID) };
  }

  it('shows an answer while it is written', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, ' Question 1 ');
    const asked = store.ask(question);
    expect(store.getState().askingId).toBe(ID);
    expect(chat().draft).not.toBe('');
    send({ type: 'start', turn: turnOf('reading'), readFrom: 0 });
    expect(chat().draft).toBe('');
    send({ type: 'text', text: 'Good ' });
    send({ type: 'text', text: 'day' });
    expect(chat().conversation?.turns).toEqual([turnOf('writing', 'Good day')]);
    send({ type: 'end', turn: turnOf('complete', 'Good day') });
    end();
    await asked;
    expect(chat()).toMatchObject({
      asking: false,
      conversation: { turns: [{ state: 'complete' }] },
    });
    expect(store.getState().askingId).toBeUndefined();
  });

  it('keeps the text when the message never arrived', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, 'Question 1');
    const asked = store.ask(question);
    end('unreachable');
    expect(await asked).toBe('unreachable');
    expect(chat()).toMatchObject({
      draft: 'Question 1',
      failure: 'unreachable',
      asking: false,
    });
  });

  it('never leaves a broken answer as still being written', async () => {
    const { store, chat } = await open();
    const asked = store.ask(question);
    send({ type: 'start', turn: turnOf('reading'), readFrom: 0 });
    send({ type: 'text', text: 'Half' });
    end('unreachable');
    await asked;
    expect(chat().conversation?.turns).toEqual([turnOf('failed', 'Half')]);
  });

  it('replaces an attempt without an answer', async () => {
    vi.mocked(loadConversation).mockResolvedValue(
      withTurns([turnOf('unavailable')]),
    );
    const { store, chat } = await open();
    void store.ask(question);
    const again = { ...turnOf('reading'), id: 2 };
    send({ type: 'start', turn: again, readFrom: 0 });
    expect(chat().conversation?.turns).toEqual([again]);
  });

  it('asks one employee at a time', async () => {
    const { store } = await open();
    void store.ask(question);
    void store.ask({ ...question, agentId: 'agent-02' });
    expect(askAgent).toHaveBeenCalledTimes(1);
  });

  it('forgets everything at sign-out, also what arrives later', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, 'Private');
    const asked = store.ask(question);
    store.reset();
    send({ type: 'start', turn: turnOf('reading'), readFrom: 0 });
    end();
    await asked;
    expect(store.getState().chats.size).toBe(0);
    expect(chat().conversation).toBeUndefined();
  });

  it('ignores a loaded conversation that is older than a message', async () => {
    const { store, chat } = await open();
    const loading = store.load(ID);
    void store.ask(question);
    send({ type: 'start', turn: turnOf('reading'), readFrom: 0 });
    await loading;
    expect(chat().conversation?.turns).toHaveLength(1);
  });
});

describe('answer text', () => {
  const render = (text: string) =>
    renderToStaticMarkup(createElement(AnswerText, { text }));

  it('shows bold text, headings and code', () => {
    expect(render('## Plan\n**One** and `two`')).toBe(
      '<p><strong>Plan</strong>\n<strong>One</strong> and <code>two</code></p>',
    );
    expect(render('Try:\n```ts\nconst a = 1;\n```\nDone')).toBe(
      '<p>Try:</p><pre tabindex="0"><code>const a = 1;</code></pre><p>Done</p>',
    );
    // Still being written.
    expect(render('```ts\nconst')).toContain('<code>const</code>');
  });

  it('never becomes HTML, a link or a picture', () => {
    const markup = render(
      '<img src=x onerror=alert(1)> [a](javascript:alert(1)) ![b](http://example.com/b.png)',
    );
    expect(markup).not.toMatch(/<(img|a|script)/);
    expect(markup).toContain('&lt;img');
  });
});

describe('chat panel', () => {
  function render(
    chat: Partial<Chat>,
    {
      id = 'agent-01',
      locale = 'en-GB',
    }: { id?: string; locale?: Locale } = {},
  ) {
    return renderToStaticMarkup(
      createElement(
        I18nContext,
        { value: I18N[locale] },
        createElement(ChatPanel, {
          person: findPerson(id, locale)!,
          inputRef: { current: null },
          chat: { draft: '', asking: false, ...chat },
          csrfToken: 'secret-token',
          report: () => Promise.resolve(),
        }),
      ),
    );
  }

  it.each(INITIAL_TEAM.employees)(
    'introduces $displayName with the model and the warning',
    ({ id, displayName }) => {
      const markup = render({ conversation: withTurns() }, { id });
      for (const text of [
        `Write to ${displayName}`,
        `Message to ${displayName}`,
        'Ollama · some-model:4b',
        'on this computer',
        'AI can make mistakes',
      ]) {
        expect(markup).toContain(text);
      }
      expect(markup).not.toContain('secret-token');
    },
  );

  it("offers Charlotte's four languages, in the shown language", () => {
    const chat = { conversation: withTurns() };
    const languages = (locale: Locale, id = 'agent-08') =>
      [
        ...(render(chat, { id, locale }).split('class="practice"')[1] ?? '')
          .split('</div>')[0]!
          .matchAll(/>([^<]+)<\/button>/g),
      ].map(([, name]) => name);
    expect(languages('en-GB')).toEqual([
      'English',
      'French',
      'Czech',
      'Spanish',
    ]);
    expect(languages('pt-BR')).toEqual([
      'inglês',
      'francês',
      'tcheco',
      'espanhol',
    ]);
    expect(languages('en-GB', 'agent-01')).toEqual([]);
  });

  it.each<[TurnState, string]>([
    ['reading', 'Sophie is reading your message…'],
    ['writing', 'Sophie is writing…'],
    ['cancelled', 'Stopped.'],
    ['cut_off', 'length limit'],
    ['unavailable', 'Ollama does not answer'],
    ['model_missing', 'not installed'],
    ['busy', 'Another answer'],
  ])('shows the state %s', (state, text) => {
    const markup = render({ conversation: withTurns([turnOf(state)]) });
    expect(markup).toContain(text);
    const running = state === 'reading' || state === 'writing';
    expect(markup.includes('aria-label="Stop answer"')).toBe(running);
    expect(markup.includes('aria-label="Send message"')).toBe(!running);
    expect(markup.includes('Try again')).toBe(!running && state !== 'cut_off');
  });

  it('says that the AI is not ready before anything is sent', () => {
    const ai: AiStatus = {
      ...CHOICE,
      status: 'problem',
      problem: 'unavailable',
    };
    expect(render({ conversation: withTurns([], ai) })).toContain(
      'Ollama does not answer',
    );
    expect(
      render({ conversation: withTurns([], { status: 'disabled' }) }),
    ).toContain('switched off');
    expect(render({ failure: 'unreachable' })).toContain(
      'The backend did not answer',
    );
  });

  it('labels invented and remote answers', () => {
    const shown = (change: Partial<typeof CHOICE>) =>
      render({ conversation: withTurns([], { ...READY, ...change }) });
    expect(shown({ simulated: true })).toContain('invented test answers');
    expect(shown({ local: false })).toContain('outside this computer');
  });

  it('shows from where the employee still reads', () => {
    const turns = [1, 2, 3].map((id) => turnOf('complete', 'Yes', id));
    const markup = render({ conversation: withTurns(turns, READY, 3) });
    const [before = '', after = ''] = markup.split('no longer sees');
    expect(before).toContain('Question 2');
    expect(after).toContain('Question 3');
    expect(render({ conversation: withTurns(turns) })).not.toContain(
      'no longer sees',
    );
  });
});
