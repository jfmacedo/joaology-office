import {
  INITIAL_TEAM,
  type AiStatus,
  type ChatEvent,
  type ChatTurn,
  type Conversation,
  type ConversationSummary,
  type TurnState,
} from '@office/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enGB } from '../i18n/en-GB.ts';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { findPerson } from '../people/roster.ts';
import {
  createConversation,
  deleteConversation,
  editConversation,
  loadAiStatus,
  loadConversation,
  loadConversations,
  sendMessage,
  stopAnswer,
} from '../services/chat.ts';
import { AnswerText } from './AnswerText.tsx';
import { ChatPanel } from './ChatPanel.tsx';
import { chatOf, createChatStore, selectedOf, type Chat } from './chatStore.ts';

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
  createdAt: id,
});
const summaryOf = (
  id: string,
  change: Partial<ConversationSummary> = {},
): ConversationSummary => ({
  id,
  agentId: 'agent-01',
  title: `Title ${id}`,
  hasContext: false,
  archivedAt: null,
  messages: 1,
  createdAt: 1,
  updatedAt: 1,
  version: 1,
  ...change,
});
const withTurns = (
  turns: ChatTurn[] = [],
  ai: AiStatus = READY,
  readFrom = 0,
): Conversation => ({
  ...summaryOf('one'),
  context: '',
  earlier: false,
  turns,
  readFrom,
  ai,
});

describe('chat store', () => {
  const ID = 'one';
  const SOPHIE = 'agent-01';
  const question = ['Question 1', 'en-GB', 'token'] as const;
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
    vi.mocked(loadConversations).mockResolvedValue([summaryOf(ID)]);
    vi.mocked(loadAiStatus).mockResolvedValue(READY);
    vi.mocked(createConversation).mockImplementation(({ id, agentId }) =>
      Promise.resolve(summaryOf(id, { agentId, title: '', messages: 0 })),
    );
    vi.mocked(editConversation).mockResolvedValue(summaryOf(ID));
    vi.mocked(deleteConversation).mockResolvedValue(undefined);
    vi.mocked(stopAnswer).mockResolvedValue(undefined);
    vi.mocked(sendMessage).mockResolvedValue(undefined);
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
    }, 10_000);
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
    vi.mocked(sendMessage).mockResolvedValueOnce('unreachable');
    expect(await store.ask(ID, ...question)).toBe('unreachable');
    expect(chat()).toMatchObject({
      draft: ' Question 1 ',
      failure: 'unreachable',
      asking: false,
    });
    vi.mocked(loadConversation).mockResolvedValue(
      withTurns([turnOf('waiting')]),
    );
    expect(await store.ask(ID, ...question)).toBeUndefined();
    expect(chat()).toMatchObject({
      draft: '',
      asking: false,
      // Also without live events.
      conversation: { turns: [{ state: 'waiting' }] },
    });
  });

  it('shows the message of another page instead of asking twice', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, 'Question 2');
    vi.mocked(sendMessage).mockResolvedValue('already_answering');
    vi.mocked(loadConversation).mockResolvedValue(
      withTurns([turnOf('reading')]),
    );
    await store.ask(ID, 'Question 2', 'en-GB', 'token');
    expect(chat()).toMatchObject({
      draft: 'Question 2',
      failure: undefined,
      conversation: { turns: [{ state: 'reading' }] },
    });
  });

  describe('when the confirmation is lost', () => {
    const old = turnOf('complete', 'Yes', 5);
    const arrived = { ...turnOf('complete', 'Yes', 6), question: 'Go on' };
    const lose = async () => {
      const page = await open([old]);
      page.store.setDraft(ID, 'Go on');
      vi.mocked(sendMessage).mockResolvedValueOnce('unreachable');
      const ask = (text = 'Go on') =>
        page.store.ask(ID, text, 'en-GB', 'token');
      expect(await ask()).toBe('unreachable');
      expect(page.chat().draft).toBe('Go on');
      return { ...page, ask };
    };
    const sent = () =>
      vi.mocked(sendMessage).mock.calls.map(([, one]) => [one.text, one.after]);

    it('sends the same message again, not a second one', async () => {
      const { ask, chat } = await lose();
      vi.mocked(loadConversation).mockResolvedValue(withTurns([old, arrived]));
      expect(await ask()).toBeUndefined();
      expect(chat()).toMatchObject({ draft: '', sent: undefined });
      // Meant this time.
      await ask();
      expect(sent()).toEqual([
        ['Go on', 5],
        ['Go on', 5],
        ['Go on', 6],
      ]);
    });

    it('notices by itself that the message has arrived', async () => {
      const heard = await lose();
      heard.send(turnEvent(arrived));
      const loaded = await lose();
      vi.mocked(loadConversation).mockResolvedValue(withTurns([old, arrived]));
      await loaded.store.load(ID);
      for (const { chat } of [heard, loaded]) {
        expect(chat()).toMatchObject({ draft: '', failure: undefined });
        expect(chat().sent).toBeUndefined();
      }
    });

    it('believes a live event more than a broken connection', async () => {
      const { store, chat, send } = await open([old]);
      store.setDraft(ID, 'Go on');
      vi.mocked(loadConversation).mockResolvedValue(withTurns([old, arrived]));
      vi.mocked(sendMessage).mockImplementationOnce(() => {
        send(turnEvent(arrived));
        return Promise.resolve('unreachable');
      });
      expect(await store.ask(ID, 'Go on', 'en-GB', 'token')).toBeUndefined();
      expect(chat()).toMatchObject({ draft: '', failure: undefined });
    });

    it('keeps what was typed since, and what did not arrive', async () => {
      const changed = await lose();
      changed.store.setDraft(ID, 'Go on, please');
      changed.send(turnEvent(arrived));
      expect(changed.chat().draft).toBe('Go on, please');
      const { chat, send, ask } = await lose();
      send(turnEvent({ ...arrived, question: 'From another window' }));
      expect(chat()).toMatchObject({ draft: 'Go on', failure: 'unreachable' });
      await ask();
      expect(sent().at(-1)).toEqual(['Go on', 6]);
    });
  });

  it('shows what is newer instead of sending into the unknown', async () => {
    const { store, chat } = await open();
    store.setDraft(ID, 'Mine');
    const other = turnOf('complete', 'Yes', 3);
    vi.mocked(sendMessage).mockResolvedValueOnce('outdated');
    vi.mocked(loadConversation).mockResolvedValue(withTurns([other]));
    expect(await store.ask(ID, 'Mine', 'en-GB', 'token')).toBe('outdated');
    expect(chat()).toMatchObject({
      draft: 'Mine',
      failure: 'outdated',
      conversation: { turns: [other] },
    });
    await store.ask(ID, 'Mine', 'en-GB', 'token');
    expect(vi.mocked(sendMessage).mock.lastCall?.[1].after).toBe(3);
    // The whole conversation is gone.
    vi.mocked(sendMessage).mockResolvedValueOnce('outdated');
    vi.mocked(loadConversation).mockResolvedValue('outdated');
    vi.mocked(loadConversations).mockResolvedValue([]);
    await store.ask(ID, 'Mine', 'en-GB', 'token');
    expect(store.getState().chats.has(ID)).toBe(false);
  });

  it('replaces an attempt without an answer', async () => {
    const { turns, send } = await open([turnOf('unavailable')]);
    const again = { ...turnOf('waiting'), id: 2 };
    send(turnEvent(again));
    expect(turns()).toEqual([again]);
  });

  it('asks several employees, but each only once at a time', async () => {
    const { store } = await open();
    await Promise.all([store.ask(ID, ...question), store.ask(ID, ...question)]);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    await Promise.all([
      store.ask(ID, ...question),
      store.ask('two', ...question),
    ]);
    expect(sendMessage).toHaveBeenCalledTimes(3);
  });

  it('follows a conversation deleted in another page', async () => {
    const { store, chat, send } = await open([turnOf('complete', 'Yes')]);
    await store.loadList();
    expect(selectedOf(store.getState(), SOPHIE)).toBe(ID);
    send({ type: 'deleted' });
    expect(chat().conversation).toBeUndefined();
    expect(selectedOf(store.getState(), SOPHIE)).toBe('new:agent-01');
  });

  it('opens the latest one that is not archived, and keeps the choice', async () => {
    const list = [
      summaryOf('old', { archivedAt: 1 }),
      summaryOf('two'),
      summaryOf(ID),
      summaryOf('will', { agentId: 'agent-02' }),
    ];
    vi.mocked(loadConversations).mockResolvedValue(list);
    const store = createChatStore();
    const selected = (agentId = SOPHIE) =>
      selectedOf(store.getState(), agentId);
    await store.loadList();
    expect(selected()).toBe('two');
    expect(selected('agent-02')).toBe('will');
    expect(selected('agent-03')).toBe('new:agent-03');
    // Another one has a newer message now.
    vi.mocked(loadConversations).mockResolvedValue(list.toReversed());
    await store.loadList();
    expect(selected()).toBe('two');
  });

  it('saves a new one with the first message, and only once', async () => {
    vi.mocked(loadConversations).mockResolvedValue([]);
    const store = createChatStore();
    await store.loadList();
    const draft = 'new:agent-01';
    await store.load(draft);
    store.setDraft(draft, 'Question 1');
    vi.mocked(createConversation).mockResolvedValueOnce('unreachable');
    expect(await store.ask(draft, ...question)).toBe('unreachable');
    expect(chatOf(store.getState(), draft).draft).toBe('Question 1');
    expect(sendMessage).not.toHaveBeenCalled();
    await store.ask(draft, ...question);
    const ids = vi.mocked(createConversation).mock.calls.map(([one]) => one.id);
    // The same ID, in case the first try did arrive.
    expect(ids[1]).toBe(ids[0]);
    expect(selectedOf(store.getState(), SOPHIE)).toBe(ids[0]);
    expect(vi.mocked(sendMessage).mock.calls[0]?.[0]).toBe(ids[0]);
    expect(store.getState().chats.has(draft)).toBe(false);
  });

  it('sends the attached files, and keeps them for the next message', async () => {
    vi.mocked(loadConversations).mockResolvedValue([]);
    const store = createChatStore();
    await store.loadList();
    const draft = 'new:agent-01';
    await store.load(draft);
    store.attach(draft, ['rent']);
    await store.ask(draft, ...question);
    const sent = () => vi.mocked(sendMessage).mock.calls.at(-1)?.[1];
    expect(sent()?.files).toEqual(['rent']);
    const saved = selectedOf(store.getState(), SOPHIE);
    expect(chatOf(store.getState(), saved).files).toEqual(['rent']);
    store.attach(saved, []);
    await store.ask(saved, ...question);
    expect(sent()).not.toHaveProperty('files');
  });

  it('sends an earlier message again with its own files', async () => {
    const { store } = await open([turnOf('failed')]);
    store.attach(ID, ['rent']);
    await store.ask(ID, ...question, ['study']);
    expect(vi.mocked(sendMessage).mock.calls[0]?.[1].files).toEqual(['study']);
    expect(chatOf(store.getState(), ID).files).toEqual(['rent']);
  });

  it('never moves what is being written to another conversation', async () => {
    vi.mocked(loadConversations).mockResolvedValue([]);
    const store = createChatStore();
    await store.loadList();
    store.setDraft('new:agent-01', 'Only for a new one');
    vi.mocked(loadConversations).mockResolvedValue([summaryOf(ID)]);
    await store.loadList();
    expect(selectedOf(store.getState(), SOPHIE)).toBe('new:agent-01');
  });

  it('adds earlier messages, and keeps them when it loads again', async () => {
    const page = [turnOf('complete', 'Yes', 5), turnOf('complete', 'Yes', 6)];
    const { store, turns, chat } = await open();
    const latest = { ...withTurns(page), earlier: true };
    vi.mocked(loadConversation).mockResolvedValue(latest);
    await store.load(ID);
    vi.mocked(loadConversation).mockResolvedValueOnce(
      withTurns([turnOf('complete', 'Yes', 4)]),
    );
    await store.loadEarlier(ID);
    expect(loadConversation).toHaveBeenLastCalledWith(ID, 5);
    expect(turns()?.map(({ id }) => id)).toEqual([4, 5, 6]);
    await store.load(ID);
    expect(turns()?.map(({ id }) => id)).toEqual([4, 5, 6]);
    expect(chat().conversation?.earlier).toBe(false);
  });

  it('loads the project again when another window has changed it', async () => {
    const { store, chat } = await open();
    vi.mocked(loadConversation).mockResolvedValue({
      ...withTurns(),
      version: 2,
      context: 'New project',
    });
    vi.mocked(loadConversations).mockResolvedValue([
      summaryOf(ID, { version: 2 }),
    ]);
    await store.loadList();
    await vi.waitFor(() => {
      expect(chat().conversation?.context).toBe('New project');
    }, 10_000);
  });

  it('forgets everything at sign-out, also what arrives later', async () => {
    const { store, chat, send } = await open();
    store.setDraft(ID, 'Private');
    const asked = store.ask(ID, ...question);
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
          chatId: 'one',
          chat: { draft: '', files: [], asking: false, ...chat },
          csrfToken: 'secret-token',
          report: () => Promise.resolve(undefined),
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
    ['interrupted', 'The office stopped before'],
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

  it('shows the project, and only reads an archived conversation', () => {
    const conversation = {
      ...withTurns([turnOf('complete', 'Yes')]),
      hasContext: true,
      context: 'Garden <b>300</b>',
      archivedAt: 1,
    };
    const markup = render({ conversation });
    expect(markup).toContain('Garden &lt;b&gt;300');
    expect(markup).toContain('This conversation is archived.');
    expect(markup).toMatch(/aria-label="Send message"[^>]*disabled/);
    expect(render({ conversation: withTurns() })).not.toContain('is archived');
  });

  it.each(['file_revoked', 'file_unusable', 'local_only'] as const)(
    'explains %s, and can try again',
    (state) => {
      const markup = render({ conversation: withTurns([turnOf(state)]) });
      expect(markup).toContain(enGB.chat.problems[state]);
      expect(markup).toContain('Try again');
    },
  );

  it('names the files of a message', () => {
    const files = [{ id: null, version: 1, shortened: true }];
    const turn = { ...turnOf('complete', 'Yes'), files };
    expect(render({ conversation: withTurns([turn]) })).toContain(
      'Files read: deleted file (not complete).',
    );
  });

  it('keeps the label of an invented answer', () => {
    const turn = { ...turnOf('complete', 'Yes'), simulated: true };
    expect(render({ conversation: withTurns([turn]) })).toContain(
      'invented test answers',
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
