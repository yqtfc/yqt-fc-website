/**
 * 构建时内容入口。CMS 与源码编辑共用 Markdown；这里负责把独立条目汇集为页面模型。
 * 排序不能依赖文件名或后台列表顺序，否则新增旧比赛会改变“最近赛果”。
 */
export type Player = {
  id: string;
  name: string;
  english: string;
  number: string;
  image: string | null;
  url: string | null;
  order: number;
  visible: boolean;
  featured: boolean;
};
export type Match = {
  id: string;
  date: string;
  time: string;
  competition: string;
  home: string;
  away: string;
  additionalTeams?: string[];
  venue: string;
  score: string | null;
  outcome: string | null;
  note: string;
  noteHtml?: string;
  videos: { url: string }[];
  status: 'planned' | 'postponed' | 'tentative' | 'completed' | 'cancelled' | 'missing-result';
};
export type FinanceRow = { label: string; cents: number | null; note?: string };
export type FinanceReport = {
  year: number;
  source: string;
  income: FinanceRow[];
  expense: FinanceRow[];
  reportedIncome: number;
  reportedExpense: number;
  reportedBalance: number;
  quarters?: {
    label: string;
    period: string;
    income: number | null;
    expense: number | null;
    balance: number | null;
  }[];
  note?: string;
  noteHtml?: string;
};
export type TrainingRecord = {
  id: string;
  date: string;
  kind: 'training' | 'match';
  status: 'recorded' | 'confirmed';
  title: string;
  camp?: string;
  time?: string;
  venue?: string;
};
export type Season = {
  year: number;
  completedSessions: number | null;
  recordsComplete: boolean;
  recordsCompleteThrough: string | null;
  completed: TrainingRecord[];
  confirmedPlans: TrainingRecord[];
  cancelledDates: string[];
  recurringEffectiveFrom: string;
  note: string;
  noteHtml?: string;
};

// 仅在 Astro 构建端读取 Markdown；React 岛通过 props 收到纯数据，不引入文件解析器。
import type { MarkdownInstance } from 'astro';
import { normalizeDocument } from '../../cms/normalize.mjs';
async function readEntries<T>(
  collection: string,
  modules: Record<string, MarkdownInstance<Record<string, unknown>>>,
): Promise<T[]> {
  return Promise.all(
    Object.entries(modules).map(async ([path, doc]) => {
      const slug = path.split('/').at(-1)!.replace(/\.md$/, '');
      const body = doc.rawContent().trim();
      const data = normalizeDocument(collection, slug, { ...doc.frontmatter, body });
      return { ...data, note: body, noteHtml: body ? await doc.compiledContent() : '' } as T;
    }),
  );
}
export const players = (
  await readEntries<Player>('players', import.meta.glob('../content/players/*.md', { eager: true }))
)
  .filter((p) => p.visible !== false)
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
export const matches = (
  await readEntries<Match>('matches', import.meta.glob('../content/matches/*.md', { eager: true }))
).sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
export const reports = (
  await readEntries<FinanceReport>(
    'finance',
    import.meta.glob('../content/finance/*.md', { eager: true }),
  )
).sort((a, b) => b.year - a.year);
export const seasons = (
  await readEntries<Season>('seasons', import.meta.glob('../content/seasons/*.md', { eager: true }))
).sort((a, b) => a.year - b.year);
