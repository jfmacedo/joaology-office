import {
  DATA_KINDS,
  type DataKind,
  type PrivacyOverview,
} from '@office/shared';
import type { Recorder } from '../audit/recorder.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { TABLES, type Row, type Table } from './tables.ts';

interface PrivacyOptions {
  storage: Storage;
  audit: Recorder;
  now?: () => number;
}

/** A text that could not be opened. It is null in the export. */
interface Damage {
  table: string;
  /** Its place in the table, counted from 1. */
  entry: number;
  column: string;
}

export interface DataExport {
  text: string;
  damaged: number;
}

const LATEST = 8.64e15;
/** Times are stored as milliseconds, which nobody can read. */
const isTimeColumn = (column: string) => column === 'at' || /_at$/.test(column);

function readable(column: string, value: unknown): unknown {
  if (typeof value !== 'bigint') return value;
  // Changed from outside, if JavaScript can't hold it.
  if (!Number.isSafeInteger(Number(value))) return String(value);
  const number = Number(value);
  return isTimeColumn(column) && Math.abs(number) <= LATEST
    ? new Date(number).toISOString()
    : number;
}

/** What is stored about the CEO and the work, and a readable copy of it. */
export function createPrivacy({
  storage: { database, cipher },
  audit,
  now = Date.now,
}: PrivacyOptions) {
  const tablesOf = (kind: DataKind) =>
    TABLES.filter((table) => table.kind === kind);

  function readTable(table: Table, damage: Damage[]): Row[] {
    const { name, texts = {}, json = [], left = {} } = table;
    const extra = table.with?.columns ?? [];
    const statement = database.prepare(
      `SELECT ${[`${name}.*`, ...extra].join(', ')}
       FROM ${name} ${table.with?.join ?? ''} ORDER BY ${name}.rowid`,
    );
    // Otherwise one number that is too large would stop the whole export.
    statement.setReadBigInts(true);
    const hidden = [...extra, ...Object.keys(left)];
    return statement.all().map((row, index) =>
      Object.fromEntries(
        Object.entries(row).flatMap(([column, value]) => {
          if (hidden.includes(column)) return [];
          if (value === null) return [[column, null]];
          try {
            const place = texts[column]?.(row);
            const text = place
              ? cipher.open(place, value)
              : readable(column, value);
            if (text instanceof Uint8Array) throw new Error('Not readable');
            const isJson = json.includes(column);
            return [[column, isJson ? JSON.parse(String(text)) : text]];
          } catch {
            damage.push({ table: name, entry: index + 1, column });
            return [[column, null]];
          }
        }),
      ),
    );
  }

  return {
    overview: (): PrivacyOverview => ({
      data: DATA_KINDS.map((kind) => {
        const table = tablesOf(kind).find(({ counted }) => counted);
        if (!table?.counted) throw new Error(`Nothing is counted for ${kind}`);
        const { name, counted } = table;
        const row = database
          .prepare(
            `SELECT count(*) AS count, min(iif(${counted} BETWEEN 0 AND
               ${String(LATEST)}, ${counted}, NULL)) AS since FROM ${name}`,
          )
          .get();
        return {
          kind,
          count: Number(row?.count),
          since: row?.since == null ? null : Number(row.since),
        };
      }),
    }),

    /**
     * Throws if the audit log can't record it. Nothing of the export is kept.
     *
     * shortcut: made in one go in memory, and the office waits meanwhile.
     * Write it piece by piece if an export takes longer than a few seconds.
     */
    export(kinds: readonly DataKind[]): DataExport {
      const damage: Damage[] = [];
      const wanted = DATA_KINDS.filter((kind) => kinds.includes(kind));
      const data = wanted.map((kind) => ({
        kind,
        tables: tablesOf(kind).map(
          (table) => [table.name, readTable(table, damage)] as const,
        ),
      }));
      const text = JSON.stringify(
        {
          format: 'joaology-office-export',
          version: 1,
          exportedAt: new Date(now()).toISOString(),
          notice:
            'This file is not encrypted. Everybody who has it can read it. Este arquivo não é criptografado. Qualquer pessoa que o tenha pode lê-lo.',
          notIncluded: Object.fromEntries(
            TABLES.flatMap(({ name, kind, left = {} }) =>
              wanted.includes(kind)
                ? Object.entries(left).map(([column, reason]) => [
                    `${name}.${column}`,
                    reason,
                  ])
                : [],
            ),
          ),
          damaged: damage,
          data: Object.fromEntries(
            data.map(({ kind, tables }) => [kind, Object.fromEntries(tables)]),
          ),
        },
        null,
        2,
      );
      inTransaction(database, () => {
        for (const { kind, tables } of data) {
          const counted = tablesOf(kind).find(({ counted }) => counted)?.name;
          const count = tables.find(([name]) => name === counted)?.[1].length;
          audit.demand({
            type: 'data-exported',
            data: kind,
            count: count ?? 0,
          });
        }
      });
      return { text, damaged: damage.length };
    },
  };
}

export type Privacy = ReturnType<typeof createPrivacy>;
