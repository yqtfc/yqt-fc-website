import test from 'node:test';
import assert from 'node:assert/strict';
import { members, schedule, team } from '../scripts/lite-parse.mjs';
import { fixtures, roster, merge } from '../scripts/sync-lite.mjs';

const calendar = (result = '未开始') =>
  [
    '# ⚽ 一起踢 FC 2026 赛季·赛事日历',
    '> _最近更新时间：2026 年 12 月 12 日_',
    '| 日期 & 时间 | 赛事类型 | 对阵 | 比赛场地 | 状态/结果 |',
    '| :-- | :-- | :-- | :-- | :-- |',
    '| 12-23 (周三) 21:00 | 友谊赛（11 人制 | **一起踢 FC** vs 精英足球 | 法兰克福足球场 | ' +
      result +
      ' |',
    '| 09-19 (周二) 18:00 | 德比战（8 人制） | **一起踢·坂田**vs **一起踢·西丽** | 海滨公园 | 2(2) - 2(1);王淇 |',
    '',
    '### 📋 积分榜速递（桃源杯 B 组）8 人制',
    '| 排名 | 球队 | 赛 | 胜 | 平 | 负 | 进/失球 | 积分 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    '| 2 | **一起踢 FC** | **5** | 3 | 2 | 0 | 11/5 | **11** |',
    '',
    '## ⚽ 队内射手榜',
    '1. **王腾** —— 4 进球 (3 助攻)',
    '---',
    '[v1]: https://example.org/clip.mp4',
  ].join('\n');
test('Lite 计划补录赛果保留视频和编号，德比不算胜负', () => {
  const old = schedule(calendar()),
    next = schedule(calendar('3:1(胜); 王腾 [📺][v1]'));
  const local = structuredClone(old.matches);
  local[0].id = 'custom';
  local[0].videos = [{ url: 'https://example.org/old.mp4' }];
  const { active: rows } = fixtures(local, old.matches, next.matches);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, 'custom');
  assert.equal(rows[0].outcome, '胜');
  assert.equal(rows[0].score, '3 : 1');
  assert.equal(rows[0].videos.length, 2);
  assert.equal(rows[1].outcome, '记录');
  assert.equal(next.standings[0].points, 11);
  assert.equal(next.scorers[0].assists, 3);
  assert.deepEqual(fixtures(rows, next.matches, next.matches).active, rows);
});
test('Lite 解析失败或覆盖独立编辑时停止', () => {
  for (const s of ['无法识别', '2:1(负)', '3:0 <img>', '2:1 [视频](javascript:bad)'])
    assert.throws(() => schedule(calendar(s)));
  assert.throws(() => merge({ number: '4' }, { number: '1' }, { number: '3' }, ['number']), /两边/);
  const matches = schedule(calendar()).matches;
  assert.throws(() => fixtures(matches, matches, matches.slice(0, 1)), /移除/);
  assert.throws(() => schedule(calendar().replace('12-23', '12-32')));
  const played = schedule(calendar('1:0')).matches;
  assert.throws(() => fixtures(played, played, matches), /比分被清空/);
});
const rosterTable = [
  '| 头像 | 名字 | 号码 |',
  '| --- | --- | --- |',
  '| ![218](./images/members/217.jpg) | [欧阳正](https://example.org/) | 8 |',
  '| 221 | 李鑫明 | |',
].join('\n');
test('Lite 姓名匹配保留历史编号、照片、推荐与排序，拒绝复用编号', () => {
  const old = members(rosterTable);
  const local = old.map((p, i) => ({
    ...p,
    id: i ? '221-lxm' : '217',
    featured: true,
    order: 20 + i,
  }));
  local.push({ name: '原档案', id: '223', order: 24 });
  const next = members(rosterTable.replace(' 8 |', ' 9 |') + '\n| 272 | 新队员 | |');
  const result = roster(local, old, next);
  assert.deepEqual(result[0], { ...local[0], number: '9' });
  assert.deepEqual(result[1], local[1]);
  assert.equal(result[2].order, 25);
  assert.throws(() => roster(local, old, old.slice(1)), /消失/);
  assert.throws(() => roster(local, old, members(rosterTable + '\n| 223 | 新队员 | |')), /编号/);
  assert.throws(() => members(rosterTable + '\n| 272 | 李鑫明 | |'), /重复/);
  assert.throws(() => members(rosterTable.replace('217.jpg', '../other.jpg')));
});
test('Lite 团队解析为纯文本，允许缺少照片', () => {
  const staff = '<img src="" alt=""><strong>职位：</strong> 教练｜Coach</p><li>执教经历</li>';
  const data = team(
    [
      '## 管理团队',
      '### Ten',
      staff,
      '## 教练团队',
      '### Alex',
      staff,
      '## 理事成员',
      '- 王腾',
      '## 历任教练',
      '- Ryan，巴西',
    ].join('\n'),
  );
  assert.equal(data.coaches[0].image, null);
  assert.equal(data.managers[0].role, '教练 / COACH');
  assert.deepEqual(data.directors, ['王腾']);
});

test('Issue 2：撤下未赛计划、改日期和对手，新增三队赛，再取消首场', () => {
  const first = schedule(calendar()).matches;
  const changed = calendar()
    .replace('12-23 (周三)', '12-24 (周四)')
    .replace('精英足球', '都是兄弟');
  const second = schedule(changed).matches;
  const last = schedule(
    changed
      .replace('未开始', '取消 ❎')
      .replace(
        '| 09-19',
        '| 12-26 (周六) 20:30 | 友谊赛（8 人制 | **一起踢·西丽**vs **一起踢·坂田** vs FC116 高中队 | 法兰克福足球场 3 号场 | 未开始 |\n| 09-19',
      ),
  ).matches;
  const stage = fixtures(first, first, second);
  assert.deepEqual(stage.withdrawn, [first[0]]);
  const next = fixtures(stage.active, second, last);
  assert.equal(next.active.length, 3);
  assert.deepEqual(next.active, fixtures(first, first, last).active);
  assert.deepEqual(next.withdrawn, []);
  assert.equal(next.active[0].status, 'cancelled');
  assert.deepEqual(next.active[1].additionalTeams, ['FC116 高中队']);
  assert.equal(next.active[1].recordOnly, true);
  assert.deepEqual(fixtures(next.active, last, last), next);
});
test('撤下待补录占位记录可归档，独立赛报、视频和赛果受保护', () => {
  const old = schedule(calendar('⌛️ 未开始').replace('12-23', '08-26')).matches;
  assert.equal(old[0].status, 'missing-result');
  assert.equal(fixtures(old, old, old.slice(1)).withdrawn.length, 1);
  for (const patch of [
    { body: '独立说明' },
    { videos: [{ url: 'https://example.org/video' }] },
    { venue: '临时球场' },
    { score: '2 : 1', status: 'completed' },
  ]) {
    assert.throws(() => fixtures([{ ...old[0], ...patch }, old[1]], old, old.slice(1)), /独立修改/);
  }
});
test('表头列顺序、时间单列、可选竖线、全角标点和不同状态', () => {
  const changed = calendar().replace(
    /\| 日期 .*?\n\| :-- .*?\n\| 12-23 .*?\n\| 09-19 .*?\n/,
    '日期 | 时间 | 比赛地点 | 对战 | 赛事 | 赛果\n--- | --- | --- | --- | --- | ---\n2026年12月26日（星期六） | 9：05 | 深圳 | 一起踢 FC VS 对手 | 友谊赛 | ２：１（胜）\n',
  );
  const m = schedule(changed).matches[0];
  assert.equal(m.time, '09:05');
  assert.equal(m.score, '2 : 1');
  for (const [status, list] of Object.entries({
    cancelled: ['取消 ❎', '❌已取消', '比赛取消'],
    postponed: ['推迟', '已延期', '延期（雨天）'],
    tentative: ['待定', '待确认', 'TBD'],
    planned: ['⌛️ 未开始', '待开赛', '已确认'],
  })) {
    for (const value of list) assert.equal(schedule(calendar(value)).matches[0].status, status);
  }
  assert.throws(() => schedule(calendar('2:1 已取消')), /第 5 行/);
  assert.throws(() => schedule(calendar().replace('对阵', '其他')), /表头/);
});
test('同日多场产生独立编号，重复行与多队不明比分须核对', () => {
  const old = schedule(calendar()).matches;
  const added = calendar().replace(
    '| 09-19',
    '| 12-23 21:00 | 友谊赛 | 一起踢 FC vs 第三队 | 大学城 | 待定 |\n| 09-19',
  );
  const next = schedule(added).matches;
  const { active } = fixtures(old, old, next);
  assert.equal(new Set(active.map((m) => m.id)).size, 3);
  assert.throws(() => schedule(added.replace('第三队', '精英足球')), /重复/);
  assert.throws(() => schedule(calendar('1:0').replace('精英足球', '精英足球 vs 第三队')), /逐场/);
});
