import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, type RefObject } from 'react';
import { Vector3 } from 'three';
import { useAgentStates } from '../../live/liveStore.ts';
import { signOf, signText, StateSign } from '../../live/WorkStatus.tsx';
import { teamIn } from '../../i18n/content.ts';
import { useI18n } from '../../i18n/I18n.ts';
import { OFFICE_DEPTH, OFFICE_WIDTH } from '@office/shared/office/layout.ts';
import type { Walker } from '../movement.ts';
import { AVATARS } from './avatars.ts';
import type { Staff } from './staff.ts';

/** Just above the tallest character. */
const TAG_HEIGHT = 2;
const SEATED_TAG_HEIGHT = 1.65;

interface NameTagsProps {
  tagsRef: RefObject<HTMLDivElement | null>;
  selectedId: string | null;
  /** Whether everyone's name is shown, not only the selected person's. */
  showNames: boolean;
}

/** Names over the canvas. Screen readers get them from the directory. */
export function NameTags({ tagsRef, selectedId, showNames }: NameTagsProps) {
  const { t, locale } = useI18n();
  const states = useAgentStates();
  const { ceo, employees } = teamIn(locale);
  return (
    <div ref={tagsRef} className="name-tags" aria-hidden="true">
      {AVATARS.map(({ personId, displayName, accent }) => {
        const selected = personId === selectedId;
        const status = states?.find(({ agentId }) => agentId === personId);
        const state = status && signOf(status);
        const named = selected || showNames;
        const role = [ceo, ...employees].find(
          ({ id }) => id === personId,
        )?.role;
        return (
          <span
            key={personId}
            // Whoever is only free needs no sign over the head.
            hidden={!named && (!state || state === 'available')}
            data-named={named}
            data-selected={selected}
            style={{ borderColor: accent }}
          >
            {state && <StateSign state={state} />}
            {named && <strong>{displayName}</strong>}
            {selected && role && ` ${role}`}
            {selected && state && ` · ${signText(t, state)}`}
          </span>
        );
      })}
    </div>
  );
}

const point = new Vector3();

interface NameTagTrackerProps extends NameTagsProps {
  ceoRef: RefObject<Walker>;
  staff: Staff;
}

/**
 * Keeps the names over the characters. Must come after the camera controls and
 * the CEO's movement.
 */
export function NameTagTracker({
  tagsRef,
  selectedId,
  showNames,
  ceoRef,
  staff,
}: NameTagTrackerProps) {
  const invalidate = useThree((state) => state.invalidate);
  const states = useAgentStates();
  useEffect(() => {
    invalidate();
  }, [selectedId, showNames, states, invalidate]);
  useFrame(({ camera, size }) => {
    const tags = tagsRef.current;
    if (!tags) return;
    camera.updateMatrixWorld();
    AVATARS.forEach((avatar, index) => {
      const tag = tags.children[index] as HTMLElement;
      if (tag.hidden) return;
      const view = staff.viewOf(avatar.personId);
      const { x, z } = view?.place ?? ceoRef.current;
      const height =
        TAG_HEIGHT +
        (SEATED_TAG_HEIGHT - TAG_HEIGHT) *
          (view ? view.seated : (ceoRef.current.seated ?? 0));
      point.set(x - OFFICE_WIDTH / 2, height, z - OFFICE_DEPTH / 2);
      point.project(camera);
      const left = ((point.x + 1) / 2) * size.width;
      const top = ((1 - point.y) / 2) * size.height;
      tag.style.setProperty(
        'transform',
        `translate(${left}px, ${top}px) translate(-50%, -100%)`,
      );
    });
  });
  return null;
}
