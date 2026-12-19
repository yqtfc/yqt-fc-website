export function registerPreviews(CMS, config) {
  const h = CMS.React.createElement;
  const money = (n) =>
    n == null
      ? '未填写'
      : !Number.isSafeInteger(n)
        ? '待修正'
        : `¥ ${(n / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const badge = (text) => h('span', { className: 'badge' }, text);
  const paragraph = (text) => h('p', { className: 'lines' }, text);
  const section = (title, body) =>
    h('section', { className: 'preview-section' }, h('h2', {}, title), body);
  function Preview(props) {
    const data = props.entry.get('data').toJS(),
      d = { ...data, note: data.body || '' },
      kind = props.entry.get('collection');
    const picture = (path, alt = '') =>
      path ? h('img', { src: props.getAsset(path)?.toString() || path, alt }) : null;
    let content;
    if (kind === 'finance') {
      const income = (d.income || []).reduce(
          (s, r) => s + (Number.isSafeInteger(r.cents) ? r.cents : 0),
          0,
        ),
        expense = (d.expense || []).reduce(
          (s, r) => s + (Number.isSafeInteger(r.cents) ? r.cents : 0),
          0,
        ),
        balance = income - expense;
      const invalid = [...(d.income || []), ...(d.expense || [])].some(
        (r) => r.cents != null && !Number.isSafeInteger(r.cents),
      );
      const table = (rows) =>
        h(
          'table',
          {},
          h(
            'tbody',
            {},
            (rows || []).map((r, i) =>
              h(
                'tr',
                { key: i },
                h('th', {}, r.label, h('small', {}, r.note)),
                h('td', {}, money(r.cents)),
              ),
            ),
          ),
        );
      content = h(
        'div',
        {},
        h('h1', {}, `${d.year || ''} · 年度财务报告`),
        h(
          'div',
          { className: 'summary' },
          [
            ['年度收入', d.income?.length ? income : null],
            ['年度支出', d.expense?.length ? expense : null],
            ['年度收支', d.income?.length && d.expense?.length ? balance : null],
          ].map(([label, n]) =>
            h(
              'article',
              { key: label },
              h('span', {}, label),
              h(
                'strong',
                {},
                invalid
                  ? '待修正金额'
                  : n === null
                    ? '待补充'
                    : label === '年度收支'
                      ? `¥ ${n < 0 ? '− ' : n > 0 ? '+ ' : ''}${money(Math.abs(n)).slice(2)}`
                      : money(n),
              ),
            ),
          ),
        ),
        section('收入从哪里来', table(d.income)),
        section('支出用在了哪里', table(d.expense)),
        (d.quarters || []).length > 0 &&
          section(
            '季度收支',
            h(
              'div',
              { className: 'cards' },
              d.quarters.map((q, i) =>
                h(
                  'article',
                  { key: i },
                  h('h3', {}, q.label),
                  paragraph(q.period),
                  paragraph(`收入 ${money(q.income)} · 支出 ${money(q.expense)}`),
                  h(
                    'strong',
                    {},
                    `收支 ${money(q.income == null || q.expense == null ? null : q.income - q.expense)}`,
                  ),
                ),
              ),
            ),
          ),
        paragraph(d.note),
      );
    } else if (kind === 'players') {
      content = h(
        'article',
        { className: 'player' },
        picture(d.image, d.name),
        badge(d.visible === false ? '已隐藏' : d.featured ? '首页推荐' : '球队成员'),
        h('div', { className: 'player-title' }, h('h1', {}, d.name), h('strong', {}, d.number)),
        paragraph(d.english),
      );
    } else if (kind === 'matches') {
      content = h(
        'article',
        { className: 'match' },
        badge(d.competition),
        paragraph(`${d.date || ''} · ${d.time || ''}`),
        h(
          'div',
          { className: 'score' },
          h('h2', {}, d.home),
          h(
            'strong',
            {},
            d.score ||
              {
                planned: '待开赛',
                postponed: '已延期',
                tentative: '待确认',
                cancelled: '已取消',
                'missing-result': '待补录',
              }[d.status] ||
              '待补录',
          ),
          h('h2', {}, [d.away, ...(d.additionalTeams ?? [])].join(' vs ')),
        ),
        paragraph(d.venue),
        paragraph(d.note),
      );
    } else if (kind === 'seasons') {
      const rows = [...(d.completed || []), ...(d.confirmedPlans || [])].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      const total = d.recordsComplete
        ? (d.completed || []).filter((e) => e.kind === 'training').length
        : d.completedSessions;
      content = h(
        'div',
        {},
        h('h1', {}, `${d.year || ''} 年训练日历`),
        h(
          'div',
          { className: 'summary' },
          h('article', {}, h('span', {}, '已完成训练'), h('strong', {}, total ?? '待补充')),
          h(
            'article',
            {},
            h('span', {}, '已确认计划'),
            h('strong', {}, (d.confirmedPlans || []).length),
          ),
        ),
        paragraph(d.note),
        section(
          '已录入日程',
          h(
            'div',
            { className: 'agenda' },
            rows.map((e, i) =>
              h(
                'article',
                { key: i },
                badge(e.status === 'recorded' ? '已完成' : '已确认计划'),
                h('h3', {}, `${e.date} · ${e.title}`),
                paragraph(`${e.camp || ''} ${e.time || ''} ${e.venue || ''}`),
              ),
            ),
          ),
        ),
        paragraph('每周常规候选日期在前台自动生成；不会计入上方的实际训练次数。'),
      );
    }

    return h(
      'main',
      { className: 'yqt-preview' },
      h(
        'header',
        {},
        h('img', { src: '/brand/logo-color.svg', alt: '一起踢完整队徽' }),
        h('span', {}, '一起踢 · 内容预览'),
      ),
      content,
      h('footer', {}, '此区域预览正在编辑的内容；完整站点以构建后的页面为准。'),
    );
  }
  for (const collection of config.collections) {
    for (const name of collection.files?.map((f) => f.name) || [collection.name])
      CMS.registerPreviewTemplate(name, Preview);
  }
  CMS.registerPreviewStyle('/admin/preview.css');
}
