import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  renameSync,
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';
import { pathToFileURL } from 'node:url';
import { readMarkdown, markdownFile } from './content-files.mjs';
import { index, matchKey, members, schedule, team } from './lite-parse.mjs';

const marker = 'scripts/lite-source.txt';
const byName = (p) => p.name;
const collection = (dir) =>
  readdirSync(dir)
    .filter((n) => n.endsWith('.md'))
    .map((n) => readMarkdown(dir + '/' + n));
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));

// Only change fields edited upstream. Never overwrite an independent edit to the same field.
export function merge(local, old, next, fields) {
  const result = { ...local };
  for (const k of fields) {
    if (equal(old[k], next[k]) || equal(local[k], next[k])) continue;
    assert(
      equal(local[k], old[k]),
      (local.name || local.id || '资料') + ' 的 ' + k + ' 在两边都改过，请核对',
    );
    result[k] = next[k];
  }
  return result;
}
export function roster(local, before, after) {
  const people = index(local, byName, '新版会员姓名');
  const old = index(before, byName, '原会员姓名');
  const incoming = index(after, byName, '新会员姓名');
  const ids = new Set(local.map((p) => p.id));
  const reordered = !equal(before.map(byName), after.slice(0, before.length).map(byName));
  const lastOrder = Math.max(...local.map((p) => p.order));
  for (const p of before) assert(incoming.has(p.name), '会员消失，请核对后归档 ' + p.name);
  return after.map((p, i) => {
    const prev = old.get(p.name),
      current = people.get(p.name);
    if (!prev) {
      assert(
        !current && !ids.has(p.id) && !before.some((x) => x.id === p.id),
        '会员重名或编号已使用 ' + p.id,
      );
      return {
        ...p,
        order: reordered ? i : lastOrder + 1 + i - before.length,
        visible: true,
        featured: false,
      };
    }
    assert(current && prev.id === p.id, '会员编号变化或档案缺失 ' + p.name);
    const item = merge(current, prev, p, ['english', 'number', 'image', 'url']);
    if (reordered) item.order = i;
    return item;
  });
}

// 已移除的计划只允许归档精简版原样发布过的占位记录。
// 已有结果、视频、说明或新版独立编辑时，需要人工确认。
function canArchive(current, prev) {
  if (
    !current ||
    !['planned', 'tentative', 'postponed', 'missing-result', 'cancelled'].includes(prev.status)
  )
    return false;
  if (prev.score || prev.videos.length || (prev.body && !/^(?:⌛️?\s*)?未开始$/.test(prev.body)))
    return false;
  return equal({ ourSide: 'home', ...current }, { ...prev, id: current.id });
}

export function fixtures(local, before, after) {
  const existing = index(local, matchKey, '新版比赛');
  const old = index(before, matchKey, '原比赛');
  const incoming = index(after, matchKey, '新比赛');
  const ids = new Set(local.map((m) => m.id));
  const withdrawn = [];
  for (const [key, prev] of old) {
    if (incoming.has(key)) continue;
    const current = existing.get(key);
    assert(canArchive(current, prev), '比赛被移除或改期，已有记录或独立修改，请核对 ' + key);
    withdrawn.push(current);
    ids.delete(current.id);
  }
  const active = after.map((m) => {
    const key = matchKey(m),
      prev = old.get(key),
      current = existing.get(key);
    if (!prev) {
      assert(!current, '新版已存在相同比赛 ' + key);
      const stem = m.date + '-' + m.time.replace(':', '').replace('待定', 'tbd');
      let id = ids.has(m.date) ? stem : m.date;
      for (let n = 2; ids.has(id); n++) id = stem + '-' + n;
      ids.add(id);
      return { ...m, id };
    }
    assert(current, '新版比赛缺失 ' + key);
    assert(!prev.score || m.score, '已有比分被清空，请核对 ' + key);
    const item = merge(current, prev, m, [
      'venue',
      'competition',
      'score',
      'status',
      'outcome',
      'body',
      'recordOnly',
    ]);
    if (!equal(prev.videos, m.videos)) {
      assert(
        prev.videos.every((v) => m.videos.some((n) => n.url === v.url)),
        '视频被替换或删除，请核对 ' + key,
      );
      item.videos = [
        ...current.videos,
        ...m.videos.filter((v) => !current.videos.some((c) => c.url === v.url)),
      ];
    }
    return item;
  });
  return { active, withdrawn };
}
function staff(local, before, after) {
  const old = index(before, byName, '原团队'),
    current = index(local, byName, '新版团队');
  assert(
    before.every((p) => after.some((a) => a.name === p.name)),
    '团队成员移除，请核对',
  );
  const result = after.map((p) => {
    if (!old.has(p.name)) {
      assert(!current.has(p.name), '团队成员重名');
      return p;
    }
    const person = current.get(p.name);
    assert(person, '新版团队成员缺失');
    const prev = old.get(p.name);
    // Preserve the edited wording of existing biographies when new items are added.
    if (
      prev.bio &&
      prev.bio.length &&
      person.bio?.length === prev.bio.length &&
      !equal(prev.bio, p.bio)
    ) {
      const start = p.bio.findIndex((_, i) => equal(p.bio.slice(i, i + prev.bio.length), prev.bio));
      if (start >= 0) {
        const updated = merge(person, prev, p, ['role', 'image']);
        updated.bio = [
          ...p.bio.slice(0, start),
          ...person.bio,
          ...p.bio.slice(start + prev.bio.length),
        ];
        return updated;
      }
    }
    return merge(person, prev, p, ['role', 'image', 'bio', 'info']);
  });
  return result.concat(local.filter((p) => !old.has(p.name)));
}

export function sync(repo, sha) {
  const git = (...args) =>
    execFileSync('git', ['-C', repo, ...args], { maxBuffer: 10 * 1024 * 1024 });
  const base = readFileSync(marker, 'utf8').trim();
  for (const id of [base, sha]) assert(/^[a-f0-9]{40}$/.test(id), '需要完整提交编号');
  assert.equal(
    git('rev-parse', 'HEAD').toString().trim(),
    sha,
    '通知已过期，请运行最新的精简版发布',
  );
  git('merge-base', '--is-ancestor', base, sha);
  const read = (id, name) => git('show', id + ':docs/' + name);
  const pair = (file, parse) =>
    [base, sha].map((id) =>
      parse(
        read(id, file + '.md')
          .toString()
          .replaceAll('\r', ''),
      ),
    );
  const writes = new Map();
  function save(file, value, original) {
    if (equal(value, original)) return;
    if (file.endsWith('.json')) writes.set(file, JSON.stringify(value, null, 2) + '\n');
    else {
      const { body, ...data } = value;
      writes.set(file, markdownFile(data, body).trimEnd() + '\n');
    }
  }
  function update(dir, items) {
    for (const item of items) {
      assert(/^[\w-]+$/.test(item.id), '编号错误');
      const file = dir + '/' + item.id + '.md';
      save(file, item, existsSync(file) ? readMarkdown(file) : null);
    }
  }
  const [a, b] = pair('schedule', schedule);
  assert.equal(a.season, b.season, '跨赛季请先核对归档');
  const matches = 'src/content/matches';
  const { active, withdrawn } = fixtures(collection(matches), a.matches, b.matches);
  const archives = new Map();
  for (const item of withdrawn) {
    assert(/^[\w-]+$/.test(item.id), '归档编号无效');
    const file = matches + '/' + item.id + '.md';
    const dest = 'archive/lite-matches/' + sha + '/' + item.id + '.md';
    assert(!existsSync(dest) && equal(readMarkdown(file), item), '归档冲突 ' + file);
    archives.set(file, dest);
  }
  update(matches, active);
  const page = 'src/content/pages/schedule.md',
    data = readMarkdown(page);
  // 精简版表头有时仍是上次手填的日期。页面显示实际赛程修改日，赛果仍以原表为准。
  for (const [entry, id] of [
    [a, base],
    [b, sha],
  ]) {
    const modified = git('log', '-1', '--format=%ct', id, '--', 'docs/schedule.md')
      .toString()
      .trim();
    assert(/^\d+$/.test(modified), '未找到赛程修改时间');
    const [y, m, d] = new Date(Number(modified) * 1000 + 8 * 3600 * 1000)
      .toISOString()
      .slice(0, 10)
      .split('-');
    entry.updatedThrough = y + ' 年 ' + Number(m) + ' 月 ' + Number(d) + ' 日';
  }
  save(page, merge(data, a, b, ['updatedThrough']), data);
  const board = 'src/data/competition.json',
    competition = json(board);
  assert.equal(a.title, b.title, '积分榜赛事变化，请核对');
  save(board, merge(competition, a, b, ['standings', 'scorers']), competition);

  const [before, after] = pair('members', members);
  const players = 'src/content/players';
  update(players, roster(collection(players), before, after));
  const [past, now] = pair('manage-team', team);
  const file = 'src/data/club.json',
    club = json(file);
  const next = { ...club };
  for (const field of ['coaches', 'managers'])
    next[field] = staff(club[field], past[field], now[field]);
  save(file, next, club);
  const teamPage = 'src/content/pages/team.md',
    current = readMarkdown(teamPage);
  const info = merge(current, past, now, ['directors']);
  info.history = staff(current.history, past.history, now.history);
  save(teamPage, info, current);

  const diff = git('diff', '--name-only', base, sha, '--', 'docs').toString().trim().split('\n');
  for (const image of new Set(
    [...after, ...now.coaches, ...now.managers].map((p) => p.image).filter(Boolean),
  )) {
    const source = image.replace('/media/', 'images/'),
      dest = 'public' + image;
    const exists = existsSync(dest);
    if (exists && !diff.includes('docs/' + source)) continue;
    const bytes = read(sha, source);
    const magic = bytes.subarray(0, 12).toString('hex');
    assert(
      /^(?:ffd8ff|89504e470d0a1a0a|52494646.{8}57454250)/.test(magic),
      '图片格式错误 ' + image,
    );
    if (exists) {
      const local = readFileSync(dest);
      if (local.equals(bytes)) continue;
      assert(local.equals(read(base, source)), '图片在两边都有变更 ' + image);
    }
    writes.set(dest, bytes);
  }
  if (diff.includes('docs/finance.md'))
    console.warn('::warning::财务数据需人工核对，新版财务未变更');
  console.log('Lite ' + sha + ' / ' + b.matches.length + ' 场比赛 / ' + after.length + ' 名会员');
  if (!writes.size && !archives.size) {
    console.log('没有需同步的字段，跳过提交和发布');
    return;
  }
  for (const [file, dest] of archives) {
    mkdirSync('archive/lite-matches/' + sha, { recursive: true });
    console.log('归档 ' + file + ' → ' + dest);
    renameSync(file, dest);
  }
  writes.set(marker, sha + '\n');
  for (const [file, value] of writes) {
    console.log(file);
    writeFileSync(file, value);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  sync(process.argv[2], process.argv[3]);
