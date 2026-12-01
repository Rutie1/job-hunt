/* 求职助手 - Supabase 数据层 + 5 个 tab 渲染逻辑 */
var SUPABASE_URL = 'https://arvpykrfraabwbnwlgje.supabase.co';
var SUPABASE_KEY = 'sb_publishable_TjINRMrM7lD8E-BIcaOlRg_-gJznHwL'; // 公开钥匙，可嵌入网页
var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
}); // 求职网站是公开匿名访问：不读写浏览器里的登录态，避免与同源其他站点的登录互相干扰

var REGION_LABEL = { ny_metro: '纽约大都会', nc: '北卡', other_us: '美国其他' };
var CATEGORY_LABEL = { quant: '量化', risk: '风险', data: '数据 / 数科', economist: '经济学家', faculty: '教职', other: '其他', rudy: 'Rudy' };
var SPONSOR_LABEL = { sponsor: '办签证 Sponsor', verified: '有H-1B记录', no: '不办签证' };
var APP_STATUS = {
  interested: '感兴趣', applied: '已投递', oa: '笔试 OA',
  interview: '面试中', offer: '已拿 offer', rejected: '被拒', withdrawn: '撤回'
};
var TASK_STATUS = { todo: '待办', doing: '进行中', done: '已完成' };

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// minimal markdown -> html for the .html resume download
function mdToHtml(md) {
  var lines = String(md).split('\n'), html = '', inList = false;
  function inline(t) {
    return esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }
  lines.forEach(function (ln) {
    var line = ln.trim();
    if (/^---+$/.test(line)) { if (inList) { html += '</ul>'; inList = false; } html += '<hr>'; return; }
    var h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) { if (inList) { html += '</ul>'; inList = false; } html += '<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>'; return; }
    if (/^[-*]\s+/.test(line)) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + inline(line.replace(/^[-*]\s+/, '')) + '</li>'; return; }
    if (inList) { html += '</ul>'; inList = false; }
    if (line) html += '<p>' + inline(line) + '</p>';
  });
  if (inList) html += '</ul>';
  return html;
}
function toast(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(function () { t.classList.remove('show'); }, 2200);
}
function loadingHTML() { return '<div class="loading">加载中…</div>'; }
function emptyHTML(text) { return '<div class="empty">' + esc(text) + '</div>'; }
function fmtDate(d) {
  if (!d) return '';
  // 数据库存的是 UTC 时间戳，按美东时区显示日期（直接截字符串会差一天）
  try {
    return new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  } catch (e) {
    return String(d).slice(0, 10);
  }
}
function fmtDateTime(d) {
  if (!d) return '';
  var x = new Date(d);
  if (isNaN(x)) return String(d);
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + ' ' + p(x.getHours()) + ':' + p(x.getMinutes());
}
function todayStr() {
  var n = new Date();
  var p = function (x) { return (x < 10 ? '0' : '') + x; };
  return n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate());
}
// deadline（YYYY-MM-DD）距离今天还有几天；null 表示无截止日期
function daysUntil(dateStr) {
  if (!dateStr) return null;
  var m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  var target = new Date(+m[1], +m[2] - 1, +m[3]);
  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

/* ---------- tab 切换 ---------- */
document.querySelectorAll('.tabbar button').forEach(function (btn) {
  btn.addEventListener('click', function () {
    document.querySelectorAll('.tabbar button').forEach(function (b) { b.classList.remove('active'); });
    document.querySelectorAll('.tab-panel').forEach(function (p) { p.classList.remove('active'); });
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    window.scrollTo(0, 0);
  });
});

/* ================= 岗位（业界 / 教职双列） ================= */
function jobCard(j) {
  var due = daysUntil(j.deadline);
  var urgent = due !== null && due >= 0 && due <= 30;
  var veryUrgent = due !== null && due >= 0 && due <= 7;
  var expired = due !== null && due < 0;
  var rec = !!j.is_recommended;
  var cls = 'card' + (urgent ? ' card-urgent' : '') + (rec ? ' card-rec' : '');
  var badges = '';
  if (veryUrgent) badges += '<span class="tag tag-deadline-hot">🔴 还有' + due + '天截止</span>';
  else if (urgent) badges += '<span class="tag tag-deadline">⏳ 还有' + due + '天截止</span>';
  else if (expired) badges += '<span class="tag tag-expired">已过截止日期</span>';
  if (rec) badges += '<span class="tag tag-rec">⭐ 推荐投递</span>';
  return '<div class="' + cls + '">' +
    '<h3>' + esc(j.title) + '</h3>' +
    '<div class="meta">' + esc(j.company || '') +
      (j.location ? ' · ' + esc(j.location) : '') +
      (j.posted_at ? ' · 发布于 ' + esc(fmtDate(j.posted_at)) : '') + '</div>' +
    '<div style="margin-top:6px;">' + badges +
      (j.region ? '<span class="tag region-' + esc(j.region) + '">' + esc(REGION_LABEL[j.region] || j.region) + '</span>' : '') +
      (j.category && j.category !== 'faculty' ? '<span class="tag">' + esc(CATEGORY_LABEL[j.category] || j.category) + '</span>' : '') +
      (j.sponsorship ? '<span class="tag sp-' + esc(j.sponsorship) + '">' + esc(SPONSOR_LABEL[j.sponsorship] || j.sponsorship) + '</span>' : '') +
    '</div>' +
    (j.match_note ? '<div class="match">' + esc(j.match_note) + '</div>' : '') +
    '<div class="actions">' +
      (j.url ? '<a class="link-btn" href="' + esc(j.url) + '" target="_blank" rel="noopener">查看详情 / 申请</a>' : '') +
      '<button class="btn small" data-add-app="' + esc(j.id) + '">加入投递</button>' +
      '<button class="btn small" data-match-job="' + esc(j.id) + '" data-match-cat="' + esc(j.category || '') + '">简历匹配</button>' +
    '</div>' +
  '</div>';
}
async function loadJobs() {
  var boxI = document.getElementById('jobs-industry');
  var boxF = document.getElementById('jobs-faculty');
  boxI.innerHTML = loadingHTML();
  boxF.innerHTML = loadingHTML();
  var region = document.getElementById('filter-region').value;
  var target = document.getElementById('filter-target').value;
  try {
    var q = sb.from('jobs').select('*').eq('is_active', true).order('posted_at', { ascending: false, nullsFirst: false }).order('discovered_at', { ascending: false }).limit(500);
    if (region) q = q.eq('region', region);
    if (target) q = q.eq('target', target);
    var res = await q;
    if (res.error) throw res.error;
    JOB_ROWS = (res.data || []).filter(function (j) { return j.category !== 'rudy'; });
    JOB_LIMIT = 40;
    renderJobs();
  } catch (e) {
    boxI.innerHTML = emptyHTML('加载失败：' + e.message);
    boxF.innerHTML = '';
  }
}
var JOB_ROWS = [];
var JOB_LIMIT = 40;
function jstat(k, v, cls) {
  return '<div class="jstat"><div class="k">' + esc(k) + '</div><div class="v num ' + (cls || '') + '">' + v + '</div></div>';
}
function renderJobStats() {
  var box = document.getElementById('jobs-stats');
  if (!box) return;
  var weekAgo = Date.now() - 7 * 86400000;
  var fresh = 0, urgent = 0, rec = 0;
  JOB_ROWS.forEach(function (j) {
    var d = j.posted_at || j.discovered_at;
    if (d && new Date(d).getTime() >= weekAgo) fresh++;
    var du = daysUntil(j.deadline);
    if (du !== null && du >= 0 && du <= 30) urgent++;
    if (j.is_recommended) rec++;
  });
  box.innerHTML =
    jstat('在招岗位', JOB_ROWS.length, 'c-brand') +
    jstat('本周新增', fresh, 'c-ok') +
    jstat('临近截止', urgent, 'c-danger') +
    jstat('推荐投递', rec, 'c-gold');
}
// 排序：30天内截止的置顶（按截止日从近到远）> 推荐投递 > 发布时间从新到旧
function sortJobs(rows) {
  function dueOf(j) { return daysUntil(j.deadline); }
  return rows.slice().sort(function (a, b) {
    var da = dueOf(a), db = dueOf(b);
    var ua = da !== null && da >= 0 && da <= 30, ub = db !== null && db >= 0 && db <= 30;
    if (ua !== ub) return ua ? -1 : 1;
    if (ua && ub && da !== db) return da - db;
    var ra = !!a.is_recommended, rb = !!b.is_recommended;
    if (ra !== rb) return ra ? -1 : 1;
    var pa = a.posted_at || '', pb = b.posted_at || '';
    if (pa !== pb) return pa < pb ? 1 : -1;
    var xa = a.discovered_at || '', xb = b.discovered_at || '';
    return xa < xb ? 1 : -1;
  });
}
function renderJobs() {
  var boxI = document.getElementById('jobs-industry');
  var boxF = document.getElementById('jobs-faculty');
  var ind = sortJobs(JOB_ROWS.filter(function (j) { return j.category !== 'faculty'; }));
  var fac = sortJobs(JOB_ROWS.filter(function (j) { return j.category === 'faculty'; }));
  boxI.innerHTML = ind.length ? ind.slice(0, JOB_LIMIT).map(jobCard).join('') : emptyHTML('暂无业界岗位，每天 17:00 自动更新后会显示在这里。');
  boxF.innerHTML = fac.length ? fac.slice(0, JOB_LIMIT).map(jobCard).join('') : emptyHTML('暂无教职岗位，下一轮自动更新后会显示在这里。');
  renderJobStats();
  [boxI, boxF].forEach(function (box) {
    box.querySelectorAll('[data-add-app]').forEach(function (b) {
      b.addEventListener('click', function () { addAppFromJob(b.dataset.addApp); });
    });
    box.querySelectorAll('[data-match-job]').forEach(function (b) {
      b.addEventListener('click', function () { requestMatch(b.dataset.matchJob, b.dataset.matchCat); });
    });
  });
  var more = document.getElementById('jobs-more');
  more.style.display = (ind.length > JOB_LIMIT || fac.length > JOB_LIMIT) ? '' : 'none';
}
async function addAppFromJob(jobId) {
  try {
    var r = await sb.from('jobs').select('*').eq('id', jobId).single();
    if (r.error) throw r.error;
    var j = r.data;
    var ins = await sb.from('applications').insert({
      job_id: j.id, company: j.company, title: j.title,
      location: j.location, url: j.url, status: 'interested',
      notes: j.category === 'rudy' ? 'Rudy · 从岗位列表加入' : '从岗位列表加入'
    });
    if (ins.error) throw ins.error;
    toast('已加入投递管理');
  } catch (e) {
    toast('加入失败：' + e.message);
  }
}
document.getElementById('filter-region').addEventListener('change', loadJobs);
document.getElementById('filter-target').addEventListener('change', loadJobs);
document.getElementById('jobs-refresh').addEventListener('click', loadJobs);
document.getElementById('jobs-more').addEventListener('click', function () {
  JOB_LIMIT += 40;
  renderJobs();
});

/* ================= Rudy 的岗位（category='rudy'，版式与萱萱的岗位页一致） ================= */
var RUDY_ROWS = [];
var RUDY_LIMIT = 40;
async function loadRudyJobs() {
  var box = document.getElementById('jobs-rudy');
  if (!box) return;
  box.innerHTML = loadingHTML();
  var region = document.getElementById('filter-region-rudy').value;
  try {
    var q = sb.from('jobs').select('*').eq('is_active', true).eq('category', 'rudy').order('posted_at', { ascending: false, nullsFirst: false }).order('discovered_at', { ascending: false }).limit(500);
    if (region) q = q.eq('region', region);
    var res = await q;
    if (res.error) throw res.error;
    RUDY_ROWS = res.data || [];
    RUDY_LIMIT = 40;
    renderRudyJobs();
  } catch (e) {
    box.innerHTML = emptyHTML('加载失败：' + e.message);
  }
}
function renderRudyStats() {
  var box = document.getElementById('rudy-stats');
  if (!box) return;
  var weekAgo = Date.now() - 7 * 86400000;
  var fresh = 0, urgent = 0, rec = 0;
  RUDY_ROWS.forEach(function (j) {
    var d = j.posted_at || j.discovered_at;
    if (d && new Date(d).getTime() >= weekAgo) fresh++;
    var du = daysUntil(j.deadline);
    if (du !== null && du >= 0 && du <= 30) urgent++;
    if (j.is_recommended) rec++;
  });
  box.innerHTML =
    jstat('在招岗位', RUDY_ROWS.length, 'c-brand') +
    jstat('本周新增', fresh, 'c-ok') +
    jstat('临近截止', urgent, 'c-danger') +
    jstat('推荐投递', rec, 'c-gold');
}
function renderRudyJobs() {
  var box = document.getElementById('jobs-rudy');
  if (!box) return;
  var rows = sortJobs(RUDY_ROWS);
  box.innerHTML = rows.length ? rows.slice(0, RUDY_LIMIT).map(jobCard).join('') : emptyHTML('暂无岗位，每天 17:00 自动更新后会显示在这里。');
  renderRudyStats();
  box.querySelectorAll('[data-add-app]').forEach(function (b) {
    b.addEventListener('click', function () { addAppFromJob(b.dataset.addApp); });
  });
  box.querySelectorAll('[data-match-job]').forEach(function (b) {
    b.addEventListener('click', function () { requestMatch(b.dataset.matchJob, b.dataset.matchCat); });
  });
  var more = document.getElementById('rudy-more');
  more.style.display = rows.length > RUDY_LIMIT ? '' : 'none';
}
document.getElementById('filter-region-rudy').addEventListener('change', loadRudyJobs);
document.getElementById('rudy-refresh').addEventListener('click', loadRudyJobs);
document.getElementById('rudy-more').addEventListener('click', function () {
  RUDY_LIMIT += 40;
  renderRudyJobs();
});

/* ================= 求职计划 ================= */
async function loadPlan() {
  var box = document.getElementById('plan-list');
  box.innerHTML = loadingHTML();
  try {
    var res = await sb.from('timeline_tasks').select('*').order('sort_order', { ascending: true });
    if (res.error) throw res.error;
    var rows = res.data || [];
    if (!rows.length) {
      box.innerHTML = emptyHTML('暂无计划任务。');
      return;
    }
    var phases = [], seen = {};
    rows.forEach(function (t) {
      if (!seen[t.phase]) { seen[t.phase] = []; phases.push(t.phase); }
      seen[t.phase].push(t);
    });
    var today = todayStr();
    box.innerHTML = phases.map(function (ph) {
      var items = seen[ph].map(function (t) {
        var overdue = t.due_date && t.due_date < today && t.status !== 'done';
        var cls = 'task-row' + (overdue ? ' overdue' : '') + (t.status === 'done' ? ' done-task' : '');
        return '<div class="' + cls + '">' +
          '<div class="grow">' +
            '<div class="t-title">' + esc(t.title) + '</div>' +
            (t.detail ? '<div class="t-detail">' + esc(t.detail) + '</div>' : '') +
            '<div style="margin-top:4px;">' +
              (t.due_date ? '<span class="tag' + (overdue ? ' overdue' : '') + '">' +
                (overdue ? '已逾期 · ' : '') + '截止 ' + esc(fmtDate(t.due_date)) + '</span>' : '') +
              (t.status === 'done' ? '<span class="tag done">已完成</span>' : '') +
            '</div>' +
          '</div>' +
          '<select data-task="' + esc(t.id) + '">' +
            Object.keys(TASK_STATUS).map(function (k) {
              return '<option value="' + k + '"' + (t.status === k ? ' selected' : '') + '>' + TASK_STATUS[k] + '</option>';
            }).join('') +
          '</select>' +
        '</div>';
      }).join('');
      return '<div class="plan-phase"><h3>' + esc(ph) + '</h3>' + items + '</div>';
    }).join('');
    box.querySelectorAll('[data-task]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        var r = await sb.from('timeline_tasks').update({ status: sel.value }).eq('id', sel.dataset.task);
        if (r.error) { toast('更新失败：' + r.error.message); loadPlan(); }
        else { toast('已更新'); loadPlan(); }
      });
    });
  } catch (e) {
    box.innerHTML = emptyHTML('加载失败：' + e.message);
  }
}
document.getElementById('plan-refresh').addEventListener('click', loadPlan);

/* ================= 投递管理 ================= */
async function loadApps() {
  var box = document.getElementById('apps-list');
  box.innerHTML = loadingHTML();
  var f = document.getElementById('apps-status-filter').value;
  try {
    var q = sb.from('applications').select('*').order('created_at', { ascending: false }).limit(300);
    if (f) q = q.eq('status', f);
    var res = await q;
    if (res.error) throw res.error;
    var rows = res.data || [];
    if (!rows.length) {
      box.innerHTML = emptyHTML('还没有投递记录。在岗位 tab 点"加入投递"，或用上方表单手动添加。');
      return;
    }
    box.innerHTML = rows.map(function (a) {
      return '<div class="card">' +
        '<h3>' + esc(a.title) + '</h3>' +
        '<div class="meta">' + esc(a.company || '') +
          (a.location ? ' · ' + esc(a.location) : '') +
          (a.applied_at ? ' · 投递于 ' + esc(fmtDate(a.applied_at)) : '') + '</div>' +
        (a.notes ? '<div class="meta">' + esc(a.notes) + '</div>' : '') +
        '<div class="status-line">' +
          '<select data-app-status="' + esc(a.id) + '">' +
            Object.keys(APP_STATUS).map(function (k) {
              return '<option value="' + k + '"' + (a.status === k ? ' selected' : '') + '>' + APP_STATUS[k] + '</option>';
            }).join('') +
          '</select>' +
          (a.url ? '<a class="link-btn" style="flex:0 0 auto;" href="' + esc(a.url) + '" target="_blank" rel="noopener">岗位链接</a>' : '') +
          '<button class="mini-btn" data-app-del="' + esc(a.id) + '">删除</button>' +
        '</div>' +
      '</div>';
    }).join('');
    box.querySelectorAll('[data-app-status]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        var upd = { status: sel.value, updated_at: new Date().toISOString() };
        if (sel.value === 'applied') upd.applied_at = todayStr();
        var r = await sb.from('applications').update(upd).eq('id', sel.dataset.appStatus);
        if (r.error) { toast('更新失败：' + r.error.message); }
        else { toast('状态已更新'); }
        loadApps();
      });
    });
    box.querySelectorAll('[data-app-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!confirm('确定删除这条投递记录吗？')) return;
        var r = await sb.from('applications').delete().eq('id', b.dataset.appDel);
        if (r.error) toast('删除失败：' + r.error.message);
        else { toast('已删除'); loadApps(); }
      });
    });
  } catch (e) {
    box.innerHTML = emptyHTML('加载失败：' + e.message);
  }
}
document.getElementById('app-form').addEventListener('submit', async function (ev) {
  ev.preventDefault();
  var fd = new FormData(ev.target);
  var payload = {
    company: (fd.get('company') || '').trim(),
    title: (fd.get('title') || '').trim(),
    location: (fd.get('location') || '').trim() || null,
    url: (fd.get('url') || '').trim() || null,
    notes: (fd.get('notes') || '').trim() || null,
    status: 'interested'
  };
  if (!payload.company || !payload.title) { toast('请填写公司和岗位名称'); return; }
  var r = await sb.from('applications').insert(payload);
  if (r.error) toast('添加失败：' + r.error.message);
  else { toast('已添加'); ev.target.reset(); loadApps(); }
});
document.getElementById('apps-status-filter').addEventListener('change', loadApps);
document.getElementById('apps-refresh').addEventListener('click', loadApps);

/* ================= 面试记录 ================= */
async function loadAppOptions() {
  var sel = document.getElementById('iv-app-select');
  try {
    var res = await sb.from('applications').select('id, company, title').order('created_at', { ascending: false }).limit(200);
    if (res.error) throw res.error;
    sel.innerHTML = '<option value="">关联投递（可选）</option>' +
      (res.data || []).map(function (a) {
        return '<option value="' + esc(a.id) + '">' + esc(a.company + ' · ' + a.title) + '</option>';
      }).join('');
  } catch (e) { /* 保持默认选项 */ }
}
async function loadInterviews() {
  var box = document.getElementById('iv-list');
  box.innerHTML = loadingHTML();
  try {
    var res = await sb.from('interviews').select('*').order('interview_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(200);
    if (res.error) throw res.error;
    var rows = res.data || [];
    if (!rows.length) {
      box.innerHTML = emptyHTML('还没有面试记录。');
      return;
    }
    box.innerHTML = rows.map(function (v) {
      return '<div class="card">' +
        '<h3>' + esc(v.company) + (v.round_desc ? ' · ' + esc(v.round_desc) : '') + '</h3>' +
        '<div class="meta">' +
          (v.interview_at ? fmtDateTime(v.interview_at) : '') +
          (v.format ? ' · ' + esc(v.format) : '') + '</div>' +
        (v.notes ? '<div class="meta"><b>过程：</b>' + esc(v.notes) + '</div>' : '') +
        (v.feedback ? '<div class="meta"><b>复盘：</b>' + esc(v.feedback) + '</div>' : '') +
        (v.follow_up ? '<div class="meta"><b>跟进：</b>' + esc(v.follow_up) + '</div>' : '') +
        '<div class="status-line"><button class="mini-btn" data-iv-del="' + esc(v.id) + '">删除</button></div>' +
      '</div>';
    }).join('');
    box.querySelectorAll('[data-iv-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!confirm('确定删除这条面试记录吗？')) return;
        var r = await sb.from('interviews').delete().eq('id', b.dataset.ivDel);
        if (r.error) toast('删除失败：' + r.error.message);
        else { toast('已删除'); loadInterviews(); }
      });
    });
  } catch (e) {
    box.innerHTML = emptyHTML('加载失败：' + e.message);
  }
}
document.getElementById('iv-form').addEventListener('submit', async function (ev) {
  ev.preventDefault();
  var fd = new FormData(ev.target);
  var at = (fd.get('interview_at') || '').trim();
  var payload = {
    company: (fd.get('company') || '').trim(),
    round_desc: (fd.get('round_desc') || '').trim() || null,
    interview_at: at ? new Date(at).toISOString() : null,
    format: (fd.get('format') || '').trim() || null,
    application_id: (fd.get('application_id') || '').trim() || null,
    notes: (fd.get('notes') || '').trim() || null,
    feedback: (fd.get('feedback') || '').trim() || null,
    follow_up: (fd.get('follow_up') || '').trim() || null
  };
  if (!payload.company) { toast('请填写公司'); return; }
  var r = await sb.from('interviews').insert(payload);
  if (r.error) toast('保存失败：' + r.error.message);
  else { toast('已保存'); ev.target.reset(); loadAppOptions(); loadInterviews(); }
});
document.getElementById('iv-refresh').addEventListener('click', loadInterviews);

/* ================= 简历模块 ================= */
var RESULT_CACHE = {};

function switchTab(id) {
  document.querySelectorAll('.tabbar button').forEach(function (b) {
    b.classList.toggle('active', b.dataset.tab === id);
  });
  document.querySelectorAll('.tab-panel').forEach(function (p) {
    p.classList.toggle('active', p.id === id);
  });
  window.scrollTo(0, 0);
}

async function extractTextFromFile(file) {
  var name = (file.name || '').toLowerCase();
  if (name.endsWith('.pdf')) {
    if (window.pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    var buf = await file.arrayBuffer();
    var pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    var parts = [];
    for (var i = 1; i <= pdf.numPages; i++) {
      var page = await pdf.getPage(i);
      var tc = await page.getTextContent();
      parts.push(tc.items.map(function (it) { return it.str; }).join(' '));
    }
    return parts.join('\n');
  }
  if (name.endsWith('.docx')) {
    var buf2 = await file.arrayBuffer();
    var res = await mammoth.extractRawText({ arrayBuffer: buf2 });
    return res.value;
  }
  return await file.text();
}

var RESUME_TYPE_LABEL = { industry: '业界', faculty: '教职', rudy: 'Rudy' };
function resumeTypeOf(r) { return (r && r.resume_type) || 'industry'; }

async function loadResumeMasters() {
  var defs = [
    { type: 'industry', box: 'resume-master-industry', empty: '还没有上传业界简历。' },
    { type: 'faculty', box: 'resume-master-faculty', empty: '还没有上传教职简历。' },
    { type: 'rudy', box: 'resume-master-rudy', empty: '还没有上传 Rudy 的简历。' }
  ];
  try {
    var r = await sb.from('resumes').select('*').eq('is_master', true).order('created_at', { ascending: false });
    if (r.error) throw r.error;
    var rows = r.data || [];
    defs.forEach(function (d) {
      var box = document.getElementById(d.box);
      if (!box) return;
      var m = rows.filter(function (x) { return resumeTypeOf(x) === d.type; })[0];
      if (!m) { box.innerHTML = '<div class="hint">' + d.empty + '</div>'; return; }
      var words = m.content_text.trim().split(/\s+/).length;
      box.innerHTML = '<div class="card"><h3>' + esc(m.title) + '</h3>' +
        '<div class="meta">' + esc(m.file_name || '') + ' · 约 ' + words + ' 词 · ' + esc(fmtDateTime(m.created_at)) + '</div>' +
        '<pre class="note-content">' + esc(m.content_text.slice(0, 600)) + (m.content_text.length > 600 ? '\n…' : '') + '</pre></div>';
    });
  } catch (e) {
    defs.forEach(function (d) {
      var box = document.getElementById(d.box);
      if (box) box.innerHTML = emptyHTML('加载失败：' + e.message);
    });
  }
}
// 同类型里找主简历；wantType 缺失时按优先级 industry > 任意一份 兜底
// 例外：'rudy' 严格只用 Rudy 自己的简历，绝不拿萱萱的简历顶替
function pickMaster(rows, wantType) {
  rows = rows || [];
  if (wantType === 'rudy') {
    return rows.filter(function (x) { return resumeTypeOf(x) === 'rudy'; })[0] || null;
  }
  return rows.filter(function (x) { return resumeTypeOf(x) === wantType; })[0] ||
         rows.filter(function (x) { return resumeTypeOf(x) === 'industry'; })[0] ||
         rows[0] || null;
}

async function loadMaterials() {
  var box = document.getElementById('material-list');
  try {
    var r = await sb.from('materials').select('*').order('created_at', { ascending: false }).limit(50);
    if (r.error) throw r.error;
    var rows = r.data || [];
    document.getElementById('material-update-wrap').style.display = rows.length ? '' : 'none';
    box.innerHTML = rows.length ? rows.map(function (m) {
      return '<label class="mat-row"><input type="checkbox" data-mat="' + esc(m.id) + '"> ' +
        '<span class="grow"><b>' + esc(m.title) + '</b> <span class="meta">' + esc(fmtDate(m.created_at)) + '</span></span>' +
        '<button class="mini-btn" data-mat-del="' + esc(m.id) + '">删除</button></label>';
    }).join('') : '<div class="hint">还没有辅助材料。</div>';
    box.querySelectorAll('[data-mat-del]').forEach(function (b) {
      b.addEventListener('click', async function (ev) {
        ev.preventDefault();
        if (!confirm('删除这份材料？')) return;
        var del = await sb.from('materials').delete().eq('id', b.dataset.matDel);
        if (del.error) toast('删除失败：' + del.error.message);
        else { toast('已删除'); loadMaterials(); }
      });
    });
  } catch (e) { box.innerHTML = emptyHTML('加载失败：' + e.message); }
}

async function handleUpload(file, kind, resumeType) {
  toast('正在解析…');
  try {
    var text = await extractTextFromFile(file);
    if (!text.trim()) { toast('没解析出文字，换一份试试'); return; }
    if (kind === 'resume') {
      var label = resumeType === 'faculty' ? '教职' : (resumeType === 'rudy' ? 'Rudy' : '业界');
      var name = prompt('给这份' + label + '简历起个名字：', file.name.replace(/\.[^.]+$/, ''));
      if (name === null) return;
      // 先把同类型的旧主简历降级（resume_type 列还没建时全按业界处理）
      var cur = await sb.from('resumes').select('*').eq('is_master', true);
      if (cur.error) throw cur.error;
      var ids = (cur.data || []).filter(function (x) { return resumeTypeOf(x) === resumeType; }).map(function (x) { return x.id; });
      if (ids.length) {
        var dem = await sb.from('resumes').update({ is_master: false }).in('id', ids);
        if (dem.error) throw dem.error;
      }
      var row = { title: (name || label + '主简历'), file_name: file.name, content_text: text, is_master: true, resume_type: resumeType };
      var ins = await sb.from('resumes').insert(row);
      if (ins.error && /resume_type/i.test(ins.error.message || '')) {
        if (resumeType === 'faculty') { toast('请先在 Supabase 里运行那段加 resume_type 列的 SQL，跑完再上传教职简历'); return; }
        delete row.resume_type;
        var ins2 = await sb.from('resumes').insert(row);
        if (ins2.error) throw ins2.error;
      } else if (ins.error) throw ins.error;
      toast(label + '简历已上传');
      loadResumeMasters();
    } else {
      var name2 = prompt('给这份材料起个名字：', file.name.replace(/\.[^.]+$/, ''));
      if (name2 === null) return;
      var ins3 = await sb.from('materials').insert({ title: (name2 || file.name), file_name: file.name, content_text: text });
      if (ins3.error) throw ins3.error;
      toast('材料已上传');
      loadMaterials();
    }
  } catch (e) { toast('失败：' + e.message); }
}

async function requestMatch(jobId, cat) {
  try {
    var wantType = (cat === 'faculty') ? 'faculty' : (cat === 'rudy' ? 'rudy' : 'industry');
    var r = await sb.from('resumes').select('*').eq('is_master', true);
    if (r.error) throw r.error;
    var rows = r.data || [];
    if (!rows.length) { toast('请先在"简历"页上传简历'); switchTab('tab-resume'); return; }
    var pick = pickMaster(rows, wantType);
    if (!pick) { toast('请先在"简历"页上传 Rudy 的简历'); switchTab('tab-resume'); return; }
    var usedType = resumeTypeOf(pick);
    var ins = await sb.from('resume_requests').insert({ type: 'match', resume_id: pick.id, job_id: jobId, status: 'pending' });
    if (ins.error) throw ins.error;
    var label = RESUME_TYPE_LABEL[usedType] || '业界';
    var note = usedType !== wantType ? '（' + RESUME_TYPE_LABEL[wantType] + '简历还没上传，先用这份顶一下）' : '';
    toast('将用' + label + '简历《' + pick.title + '》匹配' + note + '，约 20 分钟后在"简历"页查看结果');
  } catch (e) { toast('提交失败：' + e.message); }
}

async function loadResumeResults() {
  var box = document.getElementById('resume-results');
  box.innerHTML = loadingHTML();
  try {
    var r = await sb.from('resume_results').select('*').order('created_at', { ascending: false }).limit(50);
    if (r.error) throw r.error;
    var rows = r.data || [];
    if (!rows.length) { box.innerHTML = emptyHTML('还没有匹配结果。在"岗位"页点任意岗位的"简历匹配"（教职岗位会自动用教职简历），约 20 分钟后结果显示在这里。'); return; }
    rows.forEach(function (x) { RESULT_CACHE[x.id] = x; });
    // 查每条结果用的是哪份简历：resume_results.request_id -> resume_requests.resume_id -> resumes
    var reqResume = {};
    try {
      var rq = await sb.from('resume_requests').select('id,resume_id').order('created_at', { ascending: false }).limit(60);
      var rids = [];
      (rq.data || []).forEach(function (q) {
        reqResume[q.id] = q.resume_id;
        if (q.resume_id && rids.indexOf(q.resume_id) < 0) rids.push(q.resume_id);
      });
      if (rids.length) {
        var rr = await sb.from('resumes').select('*').in('id', rids);
        (rr.data || []).forEach(function (s) { reqResume['r_' + s.id] = s; });
      }
    } catch (e2) { /* 查不到就跳过这行显示 */ }
    box.innerHTML = rows.map(function (x) {
      var head = x.job_title ? ('针对 ' + x.company + ' · ' + x.job_title) : '简历更新版';
      var used = reqResume['r_' + reqResume[x.request_id]];
      var usedLine = used ? '<div class="meta">使用简历：' + esc(used.title) + '（' + (RESUME_TYPE_LABEL[resumeTypeOf(used)] || '业界') + '）</div>' : '';
      return '<div class="card"><h3>' + esc(head) + '</h3>' +
        '<div class="meta">' + esc(fmtDateTime(x.created_at)) + '</div>' + usedLine +
        (x.analysis ? '<div class="match"><b>匹配分析</b><pre class="note-content">' + esc(x.analysis) + '</pre></div>' : '') +
        (x.tailored_resume ? '<details><summary>查看定制版简历全文</summary><pre class="note-content">' + esc(x.tailored_resume) + '</pre></details>' : '') +
        (x.tailored_resume ? '<div class="actions">' +
          '<button class="btn small" data-dl="' + esc(x.id) + '" data-fmt="md">下载 .md</button> ' +
          '<button class="btn small" data-dl="' + esc(x.id) + '" data-fmt="txt">下载 .txt</button> ' +
          '<button class="btn small" data-dl="' + esc(x.id) + '" data-fmt="html">下载 .html</button></div>' : '') +
      '</div>';
    }).join('');
    box.querySelectorAll('[data-dl]').forEach(function (b) {
      b.addEventListener('click', function () {
        var x = RESULT_CACHE[b.dataset.dl];
        if (!x || !x.tailored_resume) return;
        var fmt = b.dataset.fmt || 'md';
        var base = ('resume_' + (x.company || 'custom')).replace(/\s+/g, '_');
        var content, type, ext;
        if (fmt === 'html') {
          content = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
            esc(x.company || 'Resume') + ' - Tailored Resume</title><style>body{font-family:-apple-system,Helvetica,Arial,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;line-height:1.6;color:#1c1e21}h1{font-size:22px;border-bottom:2px solid #1c1e21;padding-bottom:6px}h2{font-size:17px;margin-top:22px;color:#0a66c2}ul{padding-left:20px}li{margin:6px 0}hr{border:0;border-top:1px solid #ddd;margin:18px 0}.note{background:#fff8e1;border:1px solid #f0d060;border-radius:8px;padding:10px 12px;font-size:13px;margin-top:24px}</style></head><body>' +
            mdToHtml(x.tailored_resume) +
            '<div class="note">Tailored resume generated for ' + esc(x.company || '') + ' — ' + esc(x.job_title || '') + '. All facts are from the original resume; nothing has been invented.</div></body></html>';
          type = 'text/html;charset=utf-8'; ext = '.html';
        } else if (fmt === 'txt') {
          content = x.tailored_resume.replace(/^#{1,3}\s+/gm, '').replace(/\*\*/g, '');
          type = 'text/plain;charset=utf-8'; ext = '.txt';
        } else {
          content = x.tailored_resume;
          type = 'text/markdown;charset=utf-8'; ext = '.md';
        }
        var blob = new Blob([content], { type: type });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = base + ext;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
      });
    });
  } catch (e) { box.innerHTML = emptyHTML('加载失败：' + e.message); }
}

document.getElementById('resume-upload-industry').addEventListener('change', function (ev) {
  var f = ev.target.files[0];
  ev.target.value = '';
  if (f) handleUpload(f, 'resume', 'industry');
});
document.getElementById('resume-upload-faculty').addEventListener('change', function (ev) {
  var f = ev.target.files[0];
  ev.target.value = '';
  if (f) handleUpload(f, 'resume', 'faculty');
});
document.getElementById('resume-upload-rudy').addEventListener('change', function (ev) {
  var f = ev.target.files[0];
  ev.target.value = '';
  if (f) handleUpload(f, 'resume', 'rudy');
});
document.getElementById('material-upload').addEventListener('change', function (ev) {
  var f = ev.target.files[0];
  ev.target.value = '';
  if (f) handleUpload(f, 'material');
});
document.getElementById('material-update-btn').addEventListener('click', async function () {
  var ids = Array.prototype.map.call(document.querySelectorAll('[data-mat]:checked'), function (c) { return c.dataset.mat; });
  if (!ids.length) { toast('请先勾选材料'); return; }
  var wantType = (document.getElementById('material-update-type') || {}).value || 'industry';
  try {
    var r = await sb.from('resumes').select('*').eq('is_master', true);
    if (r.error) throw r.error;
    var rows = r.data || [];
    if (!rows.length) { toast('请先上传简历'); return; }
    var pick = pickMaster(rows, wantType);
    if (!pick) { toast('请先上传 Rudy 的简历'); return; }
    var ins = await sb.from('resume_requests').insert({ type: 'update', resume_id: pick.id, material_ids: ids, status: 'pending' });
    if (ins.error) throw ins.error;
    toast('已提交，约 20 分钟后生成新版' + (RESUME_TYPE_LABEL[resumeTypeOf(pick)] || '业界') + '简历');
  } catch (e) { toast('提交失败：' + e.message); }
});
document.getElementById('resume-refresh').addEventListener('click', function () {
  loadResumeMasters(); loadMaterials(); loadResumeResults();
});


/* ---------- 初始化 ---------- */
loadJobs();
loadRudyJobs();
loadPlan();
loadApps();
loadAppOptions();
loadInterviews();
loadResumeMasters();
loadMaterials();
loadResumeResults();

// 隐藏彩蛋：点击标题弹出给雪雪的小惊喜（标题外观保持不可点的样子）
(function () {
  var t = document.getElementById('easter-egg-title');
  var ov = document.getElementById('egg-overlay');
  if (!t || !ov) return;
  t.addEventListener('click', function () { ov.classList.add('show'); });
  document.getElementById('egg-close').addEventListener('click', function () { ov.classList.remove('show'); });
  ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('show'); });
})();

// 手机端业界/教职快捷切换
(function () {
  var cols = document.querySelector('.jobs-cols');
  var bar = document.querySelector('.jobs-switch');
  var btns = document.querySelectorAll('[data-jobs-switch]');
  if (!cols || !bar || !btns.length) return;
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      btns.forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      cols.setAttribute('data-active-col', b.dataset.jobsSwitch);
      bar.scrollIntoView({ block: 'start' });
    });
  });
})();
