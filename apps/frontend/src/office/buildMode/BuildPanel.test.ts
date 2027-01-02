import { PLACEMENTS } from '@office/shared/office/placements.ts';
import { FIXED_ITEMS } from '@office/shared/office/rules.ts';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18N, I18nContext } from '../../i18n/I18n.ts';
import { LOCALES } from '../../i18n/locales.ts';
import { BuildPanel, findingText } from './BuildPanel.tsx';
import { buildStore } from './buildStore.ts';

const POUF = 'development-pouf-3';

beforeEach(() => {
  buildStore.reset();
});

describe.each(LOCALES)('build panel in %s', (locale) => {
  const { t } = I18N[locale];
  const show = () =>
    renderToStaticMarkup(
      createElement(
        I18nContext,
        { value: I18N[locale] },
        createElement(BuildPanel),
      ),
    ).replaceAll('&#x27;', "'");

  it('says that nothing is saved yet, and how to begin', () => {
    const markup = show();
    expect(markup).toContain(t.build.notSaved);
    expect(markup).toContain(t.build.start);
    expect(markup.match(/disabled=""/g)).toHaveLength(3);
  });

  it('explains every kind of fixed furniture and offers no move', () => {
    for (const reason of ['installed', 'support', 'workstation', 'meeting']) {
      const item = {
        installed: 'reception-feature-wall-1',
        support: 'finance-credenza-1',
        workstation: 'operations-operations-desk-1',
        meeting: 'meetings-conference-table-1',
      }[reason]!;
      expect(FIXED_ITEMS.some(({ id }) => id === item)).toBe(true);
      buildStore.select(item);
      const markup = show();
      expect(markup).toContain(t.build.fixed[reason as 'installed']);
      expect(markup).not.toContain(`>${t.build.move}<`);
      expect(markup).not.toContain(`>${t.build.rotate}<`);
    }
  });

  it('shows in words whether a place is valid', () => {
    buildStore.select(POUF);
    expect(show()).toContain(t.build.ready);
    buildStore.lift();
    expect(show()).toContain(t.build.checking);
    buildStore.point(23.25, 9.6);
    const markup = show();
    expect(markup).toContain(t.build.rules['blocks-entrance']);
    expect(markup).toContain('aria-disabled="true"');
  });

  it('has a text for every rule', () => {
    const find = (id: string) => PLACEMENTS.find((item) => item.id === id);
    const text = (rule: string, items: string[], target?: string) =>
      findingText(
        I18N[locale],
        { rule: rule as 'overlaps', items, ...(target && { target }) },
        POUF,
        find,
      );
    const other = 'development-side-table-1';
    for (const rule of ['overlaps', 'rugs-overlap', 'seat-unreachable']) {
      expect(text(rule, [other, POUF])).toMatch(/: \S/);
    }
    expect(text('seat-unreachable', [POUF])).toBe(t.build.rules.ownSeat);
    expect(text('place-unreachable', [], 'finance-1')).toMatch(/Finan/);
    expect(text('place-unreachable', [], 'cafe')).toMatch(/Caf/);
    expect(text('outside-room', [POUF])).toBe(t.build.rules['outside-room']);
  });
});
