import assert from 'node:assert/strict';
import { normalizeDocument, realDate } from '../cms/normalize.mjs';
const pad = (n) => n.padStart(2, '0');
function plain(s) {
  assert(s?.trim() && !/[<>\x00-\x1f]/.test(s), '字段为空或包含 HTML');
  return s.trim();
}
function link(s) {
  assert(/^https:\/\/[^\s<>]+$/.test(s) && new URL(s).hostname, '个人主页或视频须使用 HTTPS');
  return s;
}
function photo(path, dir) {
  if (!path) return null;
  const file = path.split('?')[0];
  assert(
    file.startsWith('./images/' + dir + '/') &&
      /^\.\/images\/\w+\/[\w-]+\.(?:jpe?g|png|webp)$/i.test(file),
    '图片路径或格式无效',
  );
  return file.replace('./images/', '/media/');
}
function rows(md, n) {
  assert(md, '缺少表格');
  return md
    .trim()
    .split('\n')
    .map((line) => {
      const cells = line
        .trim()
        .split('|')
        .map((v) => v.trim().replaceAll('**', ''));
      assert(cells.shift() === '' && cells.pop() === '' && cells.length === n, '表格列数有变化');
      return cells;
    });
}
export function index(items, key, label) {
  const map = new Map(items.map((x) => [key(x), x]));
  assert(map.size && map.size === items.length, label + '为空或重复');
  return map;
}
export function members(md) {
  const table = md
    .trim()
    .match(/^\|\s*头像\s*\|\s*名字\s*\|\s*号码\s*\|\s*\n[| :\-]+\n([\s\S]+)$/m);
  assert(table, '无法识别会员表头');
  const people = rows(table[1], 3).map(([pic, who, number]) => {
    const p = pic.match(/^!\[(\d+)\]\(([^)]+)\)$/);
    const id = p?.[1] ?? pic;
    assert(/^\d+$/.test(id) && /^\d*$/.test(number), '无法识别会员编号或球衣号码');
    const ref = who.match(/^\[([^\]]+)\]\((.+)\)$/);
    const [name, ...english] = plain(ref?.[1] ?? who)
      .replace('｜', ' ')
      .split(/\s+/);
    assert(!/[[\]]/.test(name), '无法识别会员链接');
    return {
      id,
      name,
      english: english.join(' '),
      number,
      image: photo(p?.[2], 'members'),
      url: ref ? link(ref[2]) : null,
    };
  });
  index(people, (p) => p.id, '会员编号');
  index(people, (p) => p.name, '会员姓名');
  return people;
}
// 只把已知状态符号当作装饰，比分、标点和备注保留原文。
function parseResult(result, date, through, refs) {
  const videos = [];
  let body = plain(result || '待定')
    .replace(/\[([^\]]*)\](?:\[([^\]]+)\]|\(([^)]+)\))/g, (_, label, id, url) => {
      videos.push({
        label: label.replace('📺', '').trim() || '比赛片段',
        url: link(url ?? refs.get(id)),
      });
      return '';
    })
    .trim();
  assert(!/[[\]\x60\\]/.test(body), date + ' 无法识别比赛备注或视频');
  const value = body
    .replace(/[❌❎✖🚫⏳⌛🕒✅🟢🟡🔴📅⚽\uFE0F]/gu, '')
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replaceAll('（', '(')
    .replaceAll('）', ')');
  const m = value.match(
    /^(?:完赛|已结束|全场|FT)?\s*(\d{1,2})\s*(\(\d+\))?\s*[-:：–—－]\s*(\d{1,2})\s*(\(\d+\))?(?!\d)/i,
  );
  if (m) {
    assert(!/取消|延期|推迟|未开始/.test(value), date + ' 状态和比分冲突');
    const score = m[1] + (m[2] ? ' ' + m[2] : '') + ' : ' + m[3] + (m[4] ? ' ' + m[4] : '');
    return { status: 'completed', score, body, videos };
  }
  const state = value
    .split(/[;；,，。！!(]/, 1)[0]
    .trim()
    .replace(/\s+/g, '');
  let status;
  if (/^(?:已)?(?:取消|取消比赛|比赛取消|作废)$|^cancel(?:led|ed)$/i.test(state))
    status = 'cancelled';
  else if (/^(?:已)?(?:延期|推迟|延后|改期|暂缓|延期举行|待改期|postponed)$/i.test(state))
    status = 'postponed';
  else if (/^(?:待定|待确认|时间待定|暂定|TBD|[-—]+)$/i.test(state)) status = 'tentative';
  else if (/^(?:未开始|未开赛|待开赛|未进行|计划中|即将开始|已确认|scheduled)$/i.test(state))
    status = date < through ? 'missing-result' : 'planned';
  else if (/^(?:待补录|结果待补录|已结束|完赛|已完赛|赛果待更新)$/.test(state))
    status = 'missing-result';
  else throw Error(date + ' 无法识别赛果，请检查状态、比分或备注');
  if (state === value.replace(/\s+/g, '') && status !== 'missing-result') body = '';
  return { status, score: null, body, videos };
}

function match(row, year, through, refs) {
  const [when, competition, teams, venue, result] = row;
  const stamp = when
    .trim()
    .match(
      /^(?:(\d{4})[-./年])?(\d{1,2})[-./月](\d{1,2})日?\s*(?:[（(]?(?:周|星期|礼拜)[日天一二三四五六][）)]?)?\s*(?:(\d{1,2})[:：]([0-5]\d)|时间待定|待定|TBD)?$/i,
    );
  assert(
    stamp && (!stamp[1] || stamp[1] === year) && (!stamp[4] || +stamp[4] < 24),
    '无法识别比赛时间 ' + when,
  );
  const date = [year, pad(stamp[2]), pad(stamp[3])].join('-');
  const time = stamp[4] ? pad(stamp[4]) + ':' + stamp[5] : '待定';
  const sides = plain(teams).split(/\s*(?:vs\.?|对阵|🆚|⚔️?)\s*/iu);
  assert(
    sides.length >= 2 &&
      sides.every(Boolean) &&
      sides.some((s) => s.includes('一起踢')) &&
      new Set(sides).size === sides.length,
    date + ' 对阵不明确',
  );
  const [home, away, ...additionalTeams] = sides;
  const recordOnly =
    additionalTeams.length > 0 ||
    sides.every((s) => s.includes('一起踢')) ||
    competition.includes('德比战');
  const parsed = parseResult(result, date, through, refs);
  assert(!additionalTeams.length || !parsed.score, date + ' 多队赛果需按实际对阵逐场填写');
  const data = normalizeDocument('matches', date, {
    id: date,
    date,
    time,
    home,
    away,
    ...(additionalTeams.length ? { additionalTeams } : {}),
    venue: plain(venue || '场地待确认'),
    competition: plain(competition || '比赛').replace(/（([^）]+)人制$/, '（$1人制）'),
    ourSide: home.includes('一起踢') ? 'home' : 'away',
    recordOnly,
    ...parsed,
  });
  const verdict = data.body.match(/[（(]([胜负平])[）)]/)?.[1];
  assert(!verdict || recordOnly || verdict === data.outcome, date + ' 比分与胜负矛盾');
  return data;
}

export const matchKey = (m) =>
  [m.date, m.time, m.home, m.away, ...(m.additionalTeams ?? [])].join('|');

function cells(line) {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((s) =>
      s
        .replaceAll('**', '')
        .replace(/<br\s*\/?>/gi, ' ')
        .trim(),
    );
}
// 按表头定位，允许时间独立成列、调整顺序和省略两侧竖线。
// 识别出日期但找不到表头时必须报错，以免误把漏读当成撤下场次。
function parseTables(md, year, through, refs) {
  const lines = md.split('\n'),
    matches = [],
    seen = new Map();
  let header;
  for (const [i, line] of lines.entries()) {
    try {
      if (!line.includes('|')) {
        header = null;
        assert(
          !/^\s*(?:\d{4}[-./年])?\d{1,2}[-./月]\d{1,2}\s*[（(]?(?:周|星期)/.test(line),
          '赛程行缺少分隔符',
        );
        continue;
      }
      const parts = cells(line);
      if (
        parts.some((s) => /日期|比赛日/.test(s)) &&
        parts.some((s) => /对阵|对战|主队|双方|球队/.test(s))
      ) {
        const pos = (re) => parts.findIndex((s) => re.test(s));
        header = {
          count: parts.length,
          date: pos(/日期|比赛日/),
          time: pos(/^(?:开球|比赛)?时间$/),
          competition: pos(/赛事|比赛类型|类型|赛制/),
          teams: pos(/对阵|对战|主队|双方|球队/),
          venue: pos(/场地|地点|球场/),
          result: pos(/状态|结果|比分|赛果/),
        };
        assert(
          [header.date, header.competition, header.teams, header.venue, header.result].every(
            (n) => n >= 0,
          ),
          '赛程表头缺少必要列',
        );
        assert(parts.length === (header.time >= 0 ? 6 : 5), '存在未匹配的赛程列');
        continue;
      }
      if (!header) {
        assert(
          !parts.some((s) => /^(?:\d{4}[-./年])?\d{1,2}[-./月]\d{1,2}(?:日|\s|[（(]|$)/.test(s)) ||
            parts.length >= 8,
          '赛程数据找不到对应表头',
        );
        continue;
      }
      if (parts.every((s) => /^:?-+:?$/.test(s))) continue;
      assert(parts.length === header.count, '赛程列数与表头不同');
      const when = [parts[header.date], parts[header.time]].filter(Boolean).join(' ');
      const item = match(
        [
          when,
          parts[header.competition],
          parts[header.teams],
          parts[header.venue],
          parts[header.result],
        ],
        year,
        through,
        refs,
      );
      const key = matchKey(item);
      assert(!seen.has(key), '与第 ' + seen.get(key) + ' 行比赛重复');
      seen.set(key, i + 1);
      matches.push(item);
    } catch (e) {
      throw new Error('docs/schedule.md 第 ' + (i + 1) + ' 行，' + e.message, { cause: e });
    }
  }
  assert(matches.length, '未找到比赛表，保留原有赛程');
  return matches;
}
export function schedule(text) {
  const md = text.replace(/<!--[\s\S]*?-->/g, (s) => s.replace(/[^\n]/g, '')).replaceAll('\r', '');
  const stamp = md.match(/最近更新时间[：:]\s*((\d{4})\s*年\s*(\d+)\s*月\s*(\d+)\s*日)/);
  const year = md.match(/^# .*?(\d{4})\s*赛季/m)?.[1];
  assert(stamp && year, '无法识别赛季或更新日期');
  const through = [stamp[2], pad(stamp[3]), pad(stamp[4])].join('-');
  assert(realDate(through), '资料更新日期无效');
  const refs = new Map(
    [...md.matchAll(/^\[([^\]]+)\]:\s*(\S+)/gm)].map(([, id, url]) => [id, url]),
  );
  const matches = parseTables(md, year, through, refs);
  const board = md.match(
    /^### .*?积分榜.*?[（(]([^）)]+)[）)].*\n\s*\|\s*排名[^\n]+\n[| :\-]+\n((?:\|[^\n]+(?:\n|$))+)/m,
  );
  assert(board, '未识别积分榜');
  const standings = rows(board[2], 8).map(
    ([rank, team, played, won, drawn, lost, goals, points]) => {
      assert(
        [rank, played, won, drawn, lost, points].every((n) => /^\d+$/.test(n)) &&
          /^\d+\/\d+$/.test(goals),
        '积分榜格式有变化',
      );
      return {
        rank: +rank,
        team: plain(team),
        played: +played,
        won: +won,
        drawn: +drawn,
        lost: +lost,
        goals,
        points: +points,
      };
    },
  );
  index(standings, (s) => s.team, '积分榜球队');
  const lines = md
    .split(/(?:^|\n)## [^\n]*队内射手榜[^\n]*\n/)[1]
    ?.split(/\n---|\n## /)[0]
    .trim();
  assert(lines, '未识别队内射手榜');
  const scorers = lines
    .split('\n')
    .filter((s) => s.trim())
    .map((line) => {
      const m = line.match(
        /^\d+\.\s*\*\*(.+?)\*\*\s*——\s*(\d+)\s*进球\s*[（(](\d+)\s*助攻[）)]\s*$/,
      );
      assert(m, '射手榜格式有变化');
      return { name: plain(m[1]), goals: +m[2], assists: +m[3] };
    });
  index(scorers, (s) => s.name, '射手榜球员');
  return { matches, season: +year, updatedThrough: stamp[1], title: board[1], standings, scorers };
}
export function team(md) {
  const sections = new Map(
    md
      .trim()
      .split(/^## /m)
      .slice(1)
      .map((block) => {
        const [heading, ...lines] = block.trim().split('\n');
        return [heading.trim(), lines.join('\n').trim()];
      }),
  );
  const list = (heading) =>
    sections
      .get(heading)
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        assert(line.startsWith('- '), heading + ' 格式有变化');
        return plain(line.slice(2));
      });
  function staff(heading) {
    const people = sections
      .get(heading)
      .split(/^### /m)
      .slice(1)
      .map((block) => {
        const name = plain(block.split('\n')[0]);
        const role = block.match(/职位：<\/strong>\s*([^<]+)/)?.[1]?.trim();
        const pic = block.match(/<img src="([^"]*)"/);
        const bio = [...block.matchAll(/<li>([^<]+)<\/li>/g)].map((m) => plain(m[1]));
        assert(
          role && pic && bio.length && bio.length === block.split('<li>').length - 1,
          '团队资料格式有变化',
        );
        return {
          name,
          role: plain(role).replace(/｜(.+)$/, (_, en) => ' / ' + en.toUpperCase()),
          image: photo(pic[1], 'coachs'),
          bio,
        };
      });
    index(people, (p) => p.name, heading);
    return people;
  }
  const history = list('历任教练').map((line) => {
    const [name, ...rest] = line.replace(/^\[([^\]]+)\]\([^)]+\)/, '$1').split('，');
    assert(rest.length, '历任教练资料缺失');
    return { name, info: rest.join(' · ') };
  });
  return {
    coaches: staff('教练团队'),
    managers: staff('管理团队'),
    directors: list('理事成员'),
    history,
  };
}
