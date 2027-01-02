import { factsOf } from '@office/shared/office/furniture.ts';
import { ROOMS } from '@office/shared/office/layout.ts';
import type { Placement } from '@office/shared/office/placements.ts';
import {
  FIXED_ITEMS,
  fixedReason,
  type Finding,
  type LayoutItem,
} from '@office/shared/office/rules.ts';
import { NAVIGATION_TARGETS } from '@office/shared/office/targets.ts';
import { useEffect, useState } from 'react';
import { LevelIcon } from '../../events/EventParts.tsx';
import { furnitureName, roomName } from '../../i18n/content.ts';
import { useI18n, type I18n } from '../../i18n/I18n.ts';
import { ConfirmDialog } from '../../supervision/ConfirmDialog.tsx';
import { historyActionFor } from './buildKeys.ts';
import { buildStore, findItem, hasChanges, useBuild } from './buildStore.ts';

/** Where the keys work. The button that was used is gone then. */
const focusView = () =>
  document.querySelector<HTMLElement>('.office-canvas')?.focus();

const roomById = (id: string) => ROOMS.find((room) => room.id === id);

const isFixed = (item: LayoutItem | Placement): item is Placement =>
  'y' in item;

/** Why something can't stand where it is held. */
export function findingText(
  { t, locale }: I18n,
  finding: Finding,
  heldId: string,
  find: (id: string) => LayoutItem | Placement | undefined,
): string {
  const { rule, items, target } = finding;
  const other = items.find((id) => id !== heldId);
  const item = other === undefined ? undefined : find(other);
  const name = item ? furnitureName(item.asset, locale) : '';
  switch (rule) {
    case 'overlaps':
      return t.build.rules.overlaps(name);
    case 'rugs-overlap':
      return t.build.rules['rugs-overlap'](name);
    case 'seat-unreachable':
      return item
        ? t.build.rules['seat-unreachable'](name)
        : t.build.rules.ownSeat;
    case 'place-unreachable': {
      const place = NAVIGATION_TARGETS.find(({ id }) => id === target);
      const room = place && roomById(place.roomId);
      const where = room ? roomName(room, locale) : '';
      return place?.kind === 'workstation'
        ? t.build.rules.workstation(where)
        : t.build.rules.meetingPoint(where);
    }
    default:
      return t.build.rules[rule];
  }
}

/** Numbers equal furniture in a room, as in "Armchair 2". */
function namesIn(
  items: readonly (LayoutItem | Placement)[],
  locale: I18n['locale'],
) {
  const copies = new Map<string, number>();
  return items.map((item) => {
    const copy = (copies.get(item.asset) ?? 0) + 1;
    copies.set(item.asset, copy);
    const name = furnitureName(item.asset, locale);
    const many = items.filter(({ asset }) => asset === item.asset).length > 1;
    return { item, name: many ? `${name} ${copy}` : name };
  });
}

/** Undo, redo and Escape work everywhere on the page, except while typing. */
function useHistoryKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      if (event.defaultPrevented || !(target instanceof HTMLElement)) return;
      if (target.closest('input:not([type=checkbox]), textarea, dialog')) {
        return;
      }
      const action = historyActionFor(event);
      if (!action) return;
      if (action === 'cancel') {
        // One step at a time: first the held item, then the selection.
        if (buildStore.get().held) buildStore.cancel();
        else buildStore.select(null);
        return;
      }
      event.preventDefault();
      buildStore[action]();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}

/** Everything about the draft in words, and its buttons. */
export function BuildPanel() {
  const i18n = useI18n();
  const { t, locale, format } = i18n;
  const state = useBuild();
  const { held, selectedId, past, future, fine, items } = state;
  const [chosenRoom, setChosenRoom] = useState(ROOMS[0]!.id);
  const [discarding, setDiscarding] = useState(false);
  useHistoryKeys();

  const selected = findItem(state, selectedId);
  const shown = held?.item ?? selected;
  // What is clicked in the 3D view also opens its room in the list.
  if (selected && selected.roomId !== chosenRoom) {
    setChosenRoom(selected.roomId);
  }
  const inRoom = namesIn(
    [...items, ...FIXED_ITEMS].filter(({ roomId }) => roomId === chosenRoom),
    locale,
  );
  const byName = new Intl.Collator(locale, { numeric: true });
  const choices = inRoom.toSorted((a, b) => byName.compare(a.name, b.name));
  const name = inRoom.find(({ item }) => item.id === selectedId)?.name;
  const reason = selected && isFixed(selected) ? fixedReason(selected) : null;
  const room = shown && roomById(shown.roomId);
  const size =
    shown && (factsOf(shown.asset).footprint ?? factsOf(shown.asset).rug);
  const problems = held?.check.problems ?? [];
  const notes = held?.check.warnings ?? [];
  const textOf = (finding: Finding) =>
    findingText(i18n, finding, held?.item.id ?? '', (id) =>
      findItem(state, id),
    );
  const texts = (findings: readonly Finding[]) => [
    ...new Set(findings.map(textOf)),
  ];
  const changed = hasChanges(state);
  const metres = (value: number) =>
    format.number(Math.round(value * 100) / 100);

  return (
    <aside
      className="side-panel build-panel"
      data-side="right"
      aria-labelledby="build-title"
    >
      <div className="panel-header">
        <h2 id="build-title">{t.navigation.build}</h2>
      </div>
      <div className="panel-body">
        <p className="build-note">{t.build.notSaved}</p>
        <div className="button-row">
          <button
            type="button"
            disabled={past.length === 0}
            onClick={buildStore.undo}
          >
            {t.build.undo}
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={buildStore.redo}
          >
            {t.build.redo}
          </button>
          <button
            type="button"
            disabled={!changed}
            onClick={() => {
              setDiscarding(true);
            }}
          >
            {t.build.discard}
          </button>
        </div>
        <label>
          <input
            type="checkbox"
            checked={fine}
            onChange={({ target }) => {
              buildStore.setFine(target.checked);
            }}
          />
          {t.build.fine}
        </label>

        <label className="build-choice">
          {t.build.room}
          <select
            value={chosenRoom}
            onChange={({ target }) => {
              buildStore.select(null);
              setChosenRoom(target.value);
            }}
          >
            {ROOMS.map((one) => (
              <option key={one.id} value={one.id}>
                {roomName(one, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="build-choice">
          {t.build.item}
          <select
            value={selectedId ?? ''}
            onChange={({ target }) => {
              buildStore.select(target.value || null);
            }}
          >
            <option value="">{t.build.none}</option>
            {choices.map((choice) => (
              <option key={choice.item.id} value={choice.item.id}>
                {isFixed(choice.item)
                  ? t.build.fixedName(choice.name)
                  : choice.name}
              </option>
            ))}
          </select>
        </label>

        {shown && (
          <section className="build-item" aria-labelledby="build-item">
            <h3 id="build-item">{name}</h3>
            <p className="secondary">
              {room && roomName(room, locale)}
              {size && ` · ${metres(size.width)} × ${metres(size.depth)} m`}
            </p>
            {room && !reason && (
              <p className="secondary">
                {t.build.position(
                  metres(shown.x - room.x),
                  metres(shown.z - room.z),
                )}
              </p>
            )}
            {!reason && (
              <div className="button-row">
                {held ? (
                  <>
                    <button
                      type="button"
                      className="primary"
                      aria-disabled={problems.length > 0}
                      onClick={() => {
                        if (buildStore.place()) focusView();
                      }}
                    >
                      {t.build.place}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        buildStore.cancel();
                        focusView();
                      }}
                    >
                      {t.settings.cancel}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      buildStore.lift();
                      focusView();
                    }}
                  >
                    {t.build.move}
                  </button>
                )}
                <button type="button" onClick={buildStore.rotate}>
                  {t.build.rotate}
                </button>
              </div>
            )}
          </section>
        )}
        {/* Stays in the page, so that screen readers notice the change. */}
        <div className="build-status" role="status">
          {!shown && <p>{t.build.start}</p>}
          {reason && (
            <p>
              <LevelIcon level="info" />
              {t.build.fixed[reason]}
            </p>
          )}
          {selected && !reason && !held && <p>{t.build.ready}</p>}
          {held && problems.length === 0 && (
            <p>
              <LevelIcon level={held.complete ? 'success' : 'info'} />
              {held.complete ? t.build.fits : t.build.checking}
            </p>
          )}
          {texts(problems).map((text) => (
            <p key={text}>
              <LevelIcon level="error" />
              {text}
            </p>
          ))}
          {texts(notes).map((text) => (
            <p key={text}>
              <LevelIcon level="warning" />
              {text}
            </p>
          ))}
        </div>
      </div>
      {discarding && (
        <ConfirmDialog
          title={t.build.discardTitle}
          confirm={t.build.discardConfirm}
          busy={false}
          onConfirm={() => {
            buildStore.discard();
            setDiscarding(false);
          }}
          onClose={() => {
            setDiscarding(false);
          }}
        >
          <p>{t.build.discardText}</p>
        </ConfirmDialog>
      )}
    </aside>
  );
}
