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
  const turnEvent = (turn: ChatTurn): ChatEvent => ({
    type: 'turn',
    turn,
    readFrom: 0,
  });
  const text = (at: number, more: string): ChatEvent => ({
    type: 'text',
    turnId: 1,
    at,
    text: more,
  });

  beforeEach(() => {
    vi.mocked(loadConversation).mockResolvedValue(withTurns());
    vi.mocked(changeConversation).mockResolvedValue(undefined);
    vi.mocked(askAgent).mockResolvedValue(undefined);
  });
  afterEach(() => vi.resetAllMocks());

  async function open(turns: ChatTurn[] = []) {
    vi.mocked(loadConversation).mockResolvedValue(withTurns(turns));
    const store = createChatStore();
    await store.load(ID);
    const chat = () => chatOf(store.getState(), ID);
    return {
      store,
      chat,
      turns: () => chat().conversation?.turns,
      send: (event: ChatEvent) => {
        store.apply(ID, event);
      },
    };
  }

  it('shows an answer from the queue to the end', async () => {
    const { turns, send } = await open();
    send(turnEvent(turnOf('waiting')));
    expect(turns()).toEqual([turnOf('waiting')]);
    send(turnEvent(turnOf('reading')));
    send(text(0, 'Good '));
    send(text(5, 'day'));
    expect(turns()).toEqual([turnOf('writing', 'Good day')]);
    send(turnEvent(turnOf('complete', 'Good day')));
    expect(turns()).toEqual([turnOf('complete', 'Good day')]);
  });

  it('is not confused by old, repeated or missing events', async () => {
    const { turns, send } = await open([turnOf('writing', 'Good day')]);
    // Already part of what was loaded.
    send(turnEvent(turnOf('reading')));
    send(text(0, 'Good '));
    expect(turns()).toEqual([turnOf('writing', 'Good day')]);
    send(text(5, 'day, João'));
    expect(turns()).toEqual([turnOf('writing', 'Good day, João')]);
    // A piece is missing, so everything is loaded again.
    const whole = turnOf('writing', 'Good day, João. How are you?');
    vi.mocked(loadConversation).mockResolvedValue(withTurns([whole]));
    send(text(24, 'you?'));
    await vi.waitFor(() => {
      expect(turns()).toEqual([whole]);
    });
    send(turnEvent(turnOf('cancelled', 'Good')));
    send(text(4, ' day'));
    expect(turns()).toEqual([turnOf('cancelled', 'Good')]);
  });

  it('keeps an event that is newer than a loaded conversation', async () => {
    const { store, turns, send } = await open([turnOf('reading')]);
    const loading = store.load(ID);
    send(turnEvent(turnOf('complete', 'Yes')));
    await loading;
    expect(turns()).toEqual([turnOf('complete', 'Yes')]);
  });

  it('clears the field only when the message has arrived', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, ' Question 1 ');
    vi.mocked(askAgent).mockResolvedValueOnce('unreachable');
    expect(await store.ask(question)).toBe('unreachable');
    expect(chat()).toMatchObject({
      draft: ' Question 1 ',
      failure: 'unreachable',
      asking: false,
    });
    vi.mocked(loadConversation).mockResolvedValue(
      withTurns([turnOf('waiting')]),
    );
    expect(await store.ask(question)).toBeUndefined();
    expect(chat()).toMatchObject({
      draft: '',
      asking: false,
      // Also without live events.
      conversation: { turns: [{ state: 'waiting' }] },
    });
  });

  it('shows the message of another page instead of asking twice', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, 'Question 1');
    vi.mocked(askAgent).mockResolvedValue('already_answering');
    vi.mocked(loadConversation).mockResolvedValue(
      withTurns([turnOf('reading')]),
    );
    await store.ask(question);
    expect(chat()).toMatchObject({
      draft: 'Question 1',
      failure: undefined,
      conversation: { turns: [{ state: 'reading' }] },
    });
  });

  it('replaces an attempt without an answer', async () => {
    const { turns, send } = await open([turnOf('unavailable')]);
    const again = { ...turnOf('waiting'), id: 2 };
    send(turnEvent(again));
    expect(turns()).toEqual([again]);
  });

  it('asks several employees, but each only once at a time', async () => {
    const { store } = await open();
    const other = { ...question, agentId: 'agent-02' };
    await Promise.all([store.ask(question), store.ask(question)]);
    expect(askAgent).toHaveBeenCalledTimes(1);
    await Promise.all([store.ask(question), store.ask(other)]);
    expect(askAgent).toHaveBeenCalledTimes(3);
  });

  it('follows a conversation deleted in another page', async () => {
    const { turns, send } = await open([turnOf('complete', 'Yes')]);
    send({ type: 'cleared' });
    expect(turns()).toEqual([]);
  });

  it('forgets everything at sign-out, also what arrives later', async () => {
    const { store, chat, send } = await open();
    store.setDraft(ID, 'Private');
    const asked = store.ask(question);
    store.reset();
    send(turnEvent(turnOf('reading')));
    await asked;
    expect(store.getState().chats.size).toBe(0);
    expect(chat().conversation).toBeUndefined();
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
    ['waiting', 'Waiting in line'],
    ['reading', 'Sophie is reading your message…'],
    ['writing', 'Sophie is writing…'],
    ['cancelled', 'Stopped.'],
    ['cut_off', 'length limit'],
    ['unavailable', 'Ollama does not answer'],
    ['model_missing', 'not installed'],
    ['busy', 'still busy'],
    ['queue_full', 'Too many requests'],
  ])('shows the state %s', (state, text) => {
    const markup = render({ conversation: withTurns([turnOf(state)]) });
    expect(markup).toContain(text);
    const waiting = state === 'waiting';
    const running = state === 'reading' || state === 'writing' || waiting;
    expect(markup.includes('aria-label="Stop answer"')).toBe(
      running && !waiting,
    );
    expect(markup.includes('aria-label="Cancel request"')).toBe(waiting);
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
    // Refused by a pause that is over. The message must not stay.
    expect(render({ failure: 'paused' })).toContain(
      '<div role="alert" class="problem"></div>',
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
