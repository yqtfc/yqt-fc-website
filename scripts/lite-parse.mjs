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
function match(row, year, through, refs) {
  const [when, competition, teams, venue, result] = row;
  const stamp = when.match(/^(\d{1,2})-(\d{1,2})\s*(?:[（(][^）)]+[）)])?\s*(\d{1,2}):([0-5]\d)$/);
  assert(stamp && +stamp[3] < 24, '无法识别比赛时间 ' + when);
  const date = [year, pad(stamp[1]), pad(stamp[2])].join('-');
  const time = pad(stamp[3]) + ':' + stamp[4];
  const sides = plain(teams).split(/\s*vs\.?\s*/i);
  assert(
    sides.length === 2 && sides.every(Boolean) && sides.some((s) => s.includes('一起踢')),
    date + ' 对阵不明确',
  );
  const [home, away] = sides;
  const recordOnly = sides.every((s) => s.includes('一起踢')) || competition.includes('德比战');
  const videos = [];
  let body = plain(result)
    .replace(/\[([^\]]*)\](?:\[([^\]]+)\]|\(([^)]+)\))/g, (_, label, id, url) => {
      videos.push({
        label: label.replace('📺', '').trim() || '比赛片段',
        url: link(url ?? refs.get(id)),
      });
      return '';
    })
    .trim();
  assert(!/[[\]\x60\\]/.test(body), date + ' 无法识别比赛备注或视频');
  const m = body.match(/^(\d+)(\(\d+\))?\s*[-:：–]\s*(\d+)(\(\d+\))?(?!\d)/);
  let status,
    score = null;
  if (m) {
    status = 'completed';
    score = m[1] + (m[2] ? ' ' + m[2] : '') + ' : ' + m[3] + (m[4] ? ' ' + m[4] : '');
  } else if (/^(?:⌛️?\s*)?未开始$/.test(body)) {
    status = date < through ? 'missing-result' : 'planned';
    if (status === 'planned') body = '';
  } else if (/^(?:已)?取消$/.test(body)) status = 'cancelled';
  else throw Error(date + ' 无法识别赛果');
  const data = normalizeDocument('matches', date, {
    id: date,
    date,
    time,
    home,
    away,
    venue: plain(venue),
    competition: plain(competition).replace(/（([^）]+)人制$/, '（$1人制）'),
    ourSide: home.includes('一起踢') ? 'home' : 'away',
    recordOnly,
    status,
    score,
    body,
    videos,
  });
  const verdict = body.match(/[（(]([胜负平])[）)]/)?.[1];
  assert(!verdict || recordOnly || verdict === data.outcome, date + ' 比分与胜负矛盾');
  return data;
}
export const matchKey = (m) => [m.date, m.time, m.home, m.away].join('|');
export function schedule(text) {
  const md = text.replace(/<!--[\s\S]*?-->/g, '').replaceAll('\r', '');
  const stamp = md.match(/最近更新时间[：:]\s*((\d{4})\s*年\s*(\d+)\s*月\s*(\d+)\s*日)/);
  const year = md.match(/^# .*?(\d{4})\s*赛季/m)?.[1];
  assert(stamp && year, '无法识别赛季或更新日期');
  const through = [stamp[2], pad(stamp[3]), pad(stamp[4])].join('-');
  assert(realDate(through), '资料更新日期无效');
  const refs = new Map(
    [...md.matchAll(/^\[([^\]]+)\]:\s*(\S+)/gm)].map(([, id, url]) => [id, url]),
  );
  const matches = [];
  for (const block of md.matchAll(
    /^\|\s*日期[^\n]*(?:对阵|主队 vs 客队)[^\n]*\n[| :\-]+\n((?:\|[^\n]+(?:\n|$))+)/gm,
  )) {
    for (const r of rows(block[1], 5)) matches.push(match(r, year, through, refs));
  }
  index(matches, matchKey, '比赛');
  assert(
    matches.length ===
      md.split('\n').filter((line) => /^\s*\|\s*\d{1,2}-\d{1,2}/.test(line)).length,
    '存在未识别的比赛行',
  );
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
