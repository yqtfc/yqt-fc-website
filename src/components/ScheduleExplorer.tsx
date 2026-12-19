import { useState } from 'react';
import type { Match } from '../lib/content';

const monthLabel = (value: string) => `${value.slice(0, 4)} 年 ${Number(value.slice(5))} 月`;
const weekday = (date: string) =>
  new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'Asia/Shanghai' }).format(
    new Date(`${date}T12:00:00+08:00`),
  );
const shortDate = (date: string) => date.slice(5).replace('-', '.');
const statusLabel = {
  planned: '待开赛',
  completed: '已完赛',
  cancelled: '已取消',
  postponed: '已延期',
  tentative: '待确认',
  'missing-result': '结果待补录',
};
const opponents = (match: Match) => [match.away, ...(match.additionalTeams ?? [])].join(' vs ');
const matchup = (match: Match) => [match.home, opponents(match)].join(' vs ');
const result = (match: Match) => match.score || statusLabel[match.status];

export default function ScheduleExplorer({
  matches,
  updatedThrough,
}: {
  matches: Match[];
  updatedThrough: string;
}) {
  const initialMonth = (matches[0]?.date ?? new Date().toISOString().slice(0, 10)).slice(0, 7);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [month, setMonth] = useState(initialMonth);
  const [selected, setSelected] = useState<string | null>(matches[0]?.date ?? null);
  const months = [...new Set(matches.map((match) => match.date.slice(0, 7)))];
  const filtered = matches.filter((match) => month === 'all' || match.date.startsWith(month));
  const calendarMonth = month === 'all' ? initialMonth : month;
  const [year, monthNumber] = calendarMonth.split('-').map(Number);
  const offset = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;
  const days = new Date(year, monthNumber, 0).getDate();
  const selectedMatches = matches.filter(
    (match) => match.date === selected && match.date.startsWith(calendarMonth),
  );
  function moveMonth(direction: number) {
    const date = new Date(year, monthNumber - 1 + direction, 1);
    setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
    setSelected(null);
  }
  return (
    <div>
      <div className="schedule-toolbar">
        <div className="segmented" aria-label="赛程展示方式">
          <button aria-pressed={view === 'list'} onClick={() => setView('list')}>
            赛事列表
          </button>
          <button
            aria-pressed={view === 'calendar'}
            onClick={() => {
              setView('calendar');
              if (month === 'all') setMonth(initialMonth);
            }}
          >
            月历视图
          </button>
        </div>
        <label>
          <span className="sr-only">选择月份</span>
          <select
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setSelected(null);
            }}
          >
            {view === 'list' && <option value="all">全部月份</option>}
            {!months.includes(month) && month !== 'all' && (
              <option value={month}>{monthLabel(month)}</option>
            )}
            {months.map((value) => (
              <option key={value} value={value}>
                {monthLabel(value)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {view === 'list' ? (
        <div className="schedule-list">
          {filtered.length ? (
            filtered.map((match) => <Fixture key={match.id} match={match} />)
          ) : (
            <div className="empty-state">
              <h3>这个月，等待下一次集合。</h3>
              <p>暂无已确认的比赛记录。训练安排请联系队长了解。</p>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="calendar-heading">
            <h3>{monthLabel(calendarMonth)}</h3>
            <div className="calendar-controls">
              <button aria-label="上个月" onClick={() => moveMonth(-1)}>
                ←
              </button>
              <button aria-label="下个月" onClick={() => moveMonth(1)}>
                →
              </button>
            </div>
          </div>
          <div className="calendar-grid">
            {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
              <div className="calendar-weekday" key={day}>
                周{day}
              </div>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <div className="calendar-day empty" key={`empty-${i}`} aria-hidden="true" />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const date = `${calendarMonth}-${String(i + 1).padStart(2, '0')}`;
              const daily = matches.filter((m) => m.date === date);
              const match = daily[0];
              return match ? (
                <button
                  key={date}
                  className={`calendar-day has-match ${selected === date ? 'selected' : ''}`}
                  aria-pressed={selected === date}
                  aria-label={`${monthNumber}月${i + 1}日，${daily.map((m) => matchup(m) + ' ' + result(m)).join('，')}，点击查看详情`}
                  onClick={() => setSelected(date)}
                >
                  <span>{i + 1}</span>
                  <span className="calendar-event">
                    {daily.length > 1
                      ? daily.length + ' 场比赛'
                      : match.additionalTeams?.length
                        ? '多队赛'
                        : match.away}
                    <small>
                      {daily.length > 1
                        ? '查看详情'
                        : match.status === 'planned'
                          ? match.time
                          : result(match)}
                    </small>
                  </span>
                </button>
              ) : (
                <div key={date} className="calendar-day">
                  <span>{i + 1}</span>
                </div>
              );
            })}
            {Array.from({ length: (7 - ((offset + days) % 7)) % 7 }, (_, i) => (
              <div className="calendar-day empty" key={`end-${i}`} aria-hidden="true" />
            ))}
          </div>
          {selectedMatches.length ? (
            selectedMatches.map((selectedMatch) => (
              <div key={selectedMatch.id} className="selected-event" aria-live="polite">
                <div>
                  <h3>{matchup(selectedMatch)}</h3>
                  <p>
                    {selectedMatch.competition} · {selectedMatch.time} · {selectedMatch.venue}
                  </p>
                </div>
                <strong>{result(selectedMatch)}</strong>
              </div>
            ))
          ) : (
            <p className="section-note" aria-live="polite">
              {filtered.length
                ? '选择标记日期，查看比赛详情。'
                : '本月暂无已确认赛事；常规训练安排请向队长咨询。'}
            </p>
          )}
        </div>
      )}
      <p className="section-note">
        赛季资料更新至 {updatedThrough}。历史未填写结果的场次标记为“待补录”，不代表尚未进行。
      </p>
    </div>
  );
}
function Fixture({ match }: { match: Match }) {
  const hasReport = Boolean(match.noteHtml);
  return (
    <article className="fixture">
      <div className="fixture-date">
        <strong>{shortDate(match.date)}</strong>
        <span>
          {weekday(match.date)} · {match.time}
        </span>
      </div>
      {match.additionalTeams?.length ? (
        <>
          <div className="fixture-team multi-team">
            {matchup(match)}
            <small>
              {match.competition} · {match.venue}
            </small>
          </div>
          <div className="fixture-score pending">{result(match)}</div>
        </>
      ) : (
        <>
          <div className="fixture-team">
            {match.home}
            <small>{match.competition}</small>
          </div>
          <div className={`fixture-score ${!match.score ? 'pending' : ''}`}>{result(match)}</div>
          <div className="fixture-team away">
            {match.away}
            <small>{match.venue}</small>
          </div>
        </>
      )}
      <span
        className={`outcome ${match.outcome === '胜' ? 'win' : match.outcome === '负' ? 'loss' : ''}`}
      >
        {match.additionalTeams?.length
          ? '多队赛'
          : match.outcome ||
            {
              planned: '计划',
              cancelled: '取消',
              postponed: '延期',
              tentative: '待定',
              'missing-result': '待补录',
              completed: '完赛',
            }[match.status]}
      </span>
      {(hasReport || match.videos.length > 0) && (
        <div className="fixture-more">
          {hasReport && (
            <div className="markdown-body" dangerouslySetInnerHTML={{ __html: match.noteHtml! }} />
          )}
          {match.videos.map((video, i) => (
            <a key={video.url} href={video.url} target="_blank" rel="noreferrer">
              ↗ 比赛片段 {i + 1}
            </a>
          ))}
        </div>
      )}
    </article>
  );
}
