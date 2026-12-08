'use strict';

const main = document.querySelector('#main');
const sidebar = document.querySelector('#sidebar');
const dialog = document.querySelector('#dialog');
const opening = document.querySelector('#opening');
const toast = document.querySelector('#toast');
const host = window.chrome?.webview;
const previewKey = 'catcabin.local.preview';
const query = { word: '', poem: '', material: '' };
const library = { words: [], poems: [], materials: [] };
let state = makeState();
let view = 'welcome';
let room = 'study';
let englishTab = 'words', chineseTab = 'poems', noteFilter = '全部', materialFilter = '全部';
let eggFilter = '全部';
let currentPoem = '', poemHidden = false, poemDue = false, poemEdit = '';
let materialLimit = 12, selectedDay = keyOfDay();
let queue = { words: [], index: 0, reveal: false };
let dialogSubmit = null, toastTimeout = 0, lastTickDisplay = '', lastCheck = '', lastDay = '';
let breathing = 0, lastBreath = '', fireOn = true, petTouches = 0;
const catRoutes = new Map(), catGestures = new Map();
let soundRequest = 0, puzzle = null;
let openingTimeout = 0;
let initial = false;
const emitted = new Set();
const today = () => keyOfDay();
const optionMinutes = stage => stage === 'rest' ? limit(state.settings.rest, 1, 120, 5) : limit(state.settings.focus, 1, 180, 25);
const timer = new Pomodoro(optionMinutes);
const formatTime = secs => [Math.floor(secs / 60), secs % 60].map(n => String(n).padStart(2,'0')).join(':');
const timerLabel = () => ({ ready: '准备好了再开始', running: timer.stage === 'focus' ? '安静专注中' : '休息中', paused: '已暂停', finished: '这段时间结束了' })[timer.status];
const deskLampLit = () => timer.stage === 'focus' && timer.status === 'running';
const post = (type, payload = {}) => host?.postMessage({ type, ...payload });
const save = () => {
  if (host) post('save', { state });
  else try { localStorage.setItem(previewKey, JSON.stringify(state)); } catch { notify('浏览器预览无法保存这次修改。'); }
};
const activePlan = () => state.schedule.find(plan => plan.id === state.planId) || state.schedule[0];
const scheduleForDay = (plan, key) => entries(plan.items).filter(item => !item.days?.length || item.days.includes(getDate(key).getDay())).sort((a,b) => a.start.localeCompare(b.start));
const volumeKey = channel => room + (channel === 'music' ? 'MusicVolume' : 'Volume');
const volumeForRoom = channel => limit(state.settings[volumeKey(channel)], 0, 100, channel === 'music' ? 34 : room === 'study' ? 55 : 50);
const linkedMood = () => ['疲惫', '烦躁'].includes(state.moods[today()]);

class SoundChannel {
  constructor(channel) {
    this.channel = channel;
    this.kind = this.current = null;
    this.request = this.watchdog = 0;
    this.loading = false;
  }
  play(kind) {
    if (kind === this.kind) { this.volume(); return; }
    this.stop();
    if (!kind) return;
    this.kind = kind;
    this.loading = true;
    if (host) {
      const request = this.request = ++soundRequest;
      post('sound-play', { channel: this.channel, sound: kind, volume: volumeForRoom(this.channel), request });
      this.watchdog = setTimeout(() => this.status(request, 'failed'), 4500);
    } else this.playInPage(kind);
  }
  playInPage(kind) {
    const audio = new Audio('assets/windows-audio/' + kind + '.wav');
    audio.loop = true;
    audio.volume = volumeForRoom(this.channel) / 100;
    this.current = audio;
    audio.play().then(() => {
      if (this.current !== audio) return;
      this.playing();
    }).catch(() => {
      if (this.current !== audio) return;
      this.stop();
      ambience.indicator();
      notify('声音没有启动。请检查 Windows 的扬声器或耳机输出。');
    });
  }
  playing() {
    this.loading = false;
    if (this.kind?.startsWith('study-') && unlock('study-dial')) save();
    if (this.kind === 'rain' && room === 'rest' && unlock('rain-window')) save();
    ambience.indicator();
  }
  status(request, status) {
    if (request !== this.request || !this.kind || this.current) return;
    clearTimeout(this.watchdog);
    if (status === 'playing') this.playing();
    if (status === 'failed') {
      post('sound-stop', { channel: this.channel });
      this.playInPage(this.kind);
    }
  }
  fade(audio, end, stop = false) {
    clearInterval(audio.fadeTimer);
    const base = audio.volume;
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 320;
    const from = performance.now();
    audio.fadeTimer = setInterval(() => {
      const k = Math.min(1, (performance.now() - from) / duration);
      audio.volume = base + (end - base) * k;
      if (k === 1) {
        clearInterval(audio.fadeTimer);
        if (stop) audio.pause();
      }
    }, 32);
  }
  stop() {
    clearTimeout(this.watchdog);
    if (host && this.kind && !this.current) post('sound-stop', { channel: this.channel });
    if (this.current) this.fade(this.current, 0, true);
    this.current = null;
    this.kind = null;
    this.loading = false;
  }
  volume() {
    if (this.current) this.fade(this.current, volumeForRoom(this.channel) / 100);
    else if (host && this.kind) post('sound-volume', { channel: this.channel, volume: volumeForRoom(this.channel) });
  }
}

const ambience = {
  ambient: new SoundChannel('ambient'), music: new SoundChannel('music'),
  start(kind) {
    const channel = roomTracks[room].music.some(([key]) => key === kind) ? this.music : this.ambient;
    channel.play(channel.kind === kind ? null : kind);
  },
  selected(kind) { return this.ambient.kind === kind || this.music.kind === kind; },
  status(request, status) {
    if (status === 'test-failed') notify('试音没有启动。请检查 Windows 的扬声器或耳机输出。');
    else [this.ambient, this.music].find(channel => channel.request === request)?.status(request, status);
  },
  indicator() {
    const node = document.querySelector('[data-sound-status]');
    if (node) node.textContent = this.description();
    document.querySelectorAll('[data-volume-for]').forEach(label => {
      label.textContent = volumeForRoom(label.dataset.volumeFor) + '%';
    });
    document.querySelectorAll('[data-action="noise"]').forEach(button => {
      button.setAttribute('aria-pressed', String(this.selected(button.dataset.value)));
    });
  },
  description() {
    const active = [this.ambient, this.music].filter(channel => channel.kind);
    if (!active.length) return '当前未播放';
    if (active.every(channel => !volumeForRoom(channel.channel))) return '音量为 0%，当前静音。';
    if (active.some(channel => channel.loading)) return '正在打开声音…';
    return active.length === 2 ? '正在播放 · 环境声和纯音乐' : '正在播放 · ' + volumeForRoom(active[0].channel) + '%';
  },
  stop() {
    this.ambient.stop();
    this.music.stop();
    this.indicator();
  }
};

function notify(text, native = false, sound = false) {
  toast.querySelector('#toast-text').textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 8500);
  if (native) post('notice', { text, sound });
}
function pingCat(effect = '', text = '') {
  post('cat', { sprite: spriteForRoom(), effect, text });
}
function spriteForRoom() {
  if (room === 'rest') return { 'cat-amber':'cat-sleep-amber', 'cat-cloud':'cat-sleep-cloud' }[state.outfit] || 'cat-sleep';
  if (view === 'focus' && timer.status === 'running') return 'cat-resting';
  if (linkedMood()) return 'cat-resting';
  return ['cat-moss', 'cat-book', 'cat-stretch', 'cat-cloud', 'cat-amber'].includes(state.outfit) ? state.outfit : 'cat-study';
}
function syncHost() {
  post('pet', { enabled: view !== 'welcome' && !!state.settings.pet, sound: !!state.settings.catSound,
    scale: limit(state.settings.petScale, 50, 175, 100), opacity: limit(state.settings.petOpacity, 25, 100, 100) });
  pingCat();
  sendTimer();
}
function sendTimer() {
  post('timer', { visible: !!state.settings.overlay && (timer.status === 'running' || timer.status === 'paused'),
    running: timer.status === 'running', time: formatTime(timer.remaining), stage: timer.stage === 'rest' ? '休息' : '专注' });
}
function finishOpening() {
  if (!opening.open) return;
  clearTimeout(openingTimeout);
  opening.close();
  main.focus({preventScroll:true});
  syncHost();
}
function enterCabin() {
  if (view !== 'welcome') return;
  const playOpening = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (playOpening) {
    opening.showModal();
    openingTimeout = setTimeout(finishOpening,1700);
  }
  state.welcomed = true;
  unlock('threshold');
  goto('study');
  save();
  if (!playOpening) syncHost();
}
opening.addEventListener('animationend', event => {
  if (event.target === opening && event.animationName === 'opening-finish') finishOpening();
});
opening.addEventListener('cancel', event => { event.preventDefault(); finishOpening(); });
function goto(next) {
  const nextRoom = ['rest','diary'].includes(next) ? 'rest' :
    ['study','plans','english','chinese','logs','focus','welcome'].includes(next) ? 'study' : room;
  if (room !== nextRoom) {
    ambience.stop();
    breathing = 0;
    room = nextRoom;
    catRoutes.clear();
    if (room === 'rest') {
      fireOn = true;
      state.daysRested[today()] = true;
      if (linkedMood()) unlock('breathe');
      if ([0,1,11].includes(new Date().getMonth())) unlock('winter');
      save();
    }
  }
  view = next;
  if (view !== 'rest') breathing = 0;
  if (next === 'chinese' && chineseTab === 'materials') markMaterialRead();
  if (next === 'study') checkEggs();
  render();
  post('theme', { room: view === 'welcome' ? 'welcome' : room });
  pingCat();
  window.scrollTo({top:0});
  main.focus({preventScroll:true});
}
function render() {
  const former = document.activeElement;
  const previousFocus = former && !dialog.contains(former) ? { id:former.id, action:former.dataset?.action, value:former.dataset?.value, change:former.dataset?.change } : null;
  document.body.className = (room === 'rest' ? 'rest ' : '') + (view === 'welcome' ? 'welcome-page' : view === 'focus' ? 'focus' : '');
  document.body.dataset.page = view;
  sidebar.innerHTML = navView();
  switch (view) {
    case 'welcome': main.innerHTML = welcomeView(); break;
    case 'study': main.innerHTML = studyView(); break;
    case 'rest': main.innerHTML = restView(); break;
    case 'plans': main.innerHTML = plansView(); break;
    case 'english': main.innerHTML = englishView(); break;
    case 'chinese': main.innerHTML = chineseView(); break;
    case 'diary': main.innerHTML = heading('情绪日记', '这里收着你写给自己的话。', act('diary-entry','＋ 记一句','','button primary')) + panel('我的日记', recordList(state.diary, 'diary-entry', '等想说的时候，再留下一句。')); break;
    case 'logs': main.innerHTML = heading('学习记录', '随手记一下做过的题和花过的时间。', act('log','＋ 加一条','','button primary')) + panel('学习记录', recordList(state.logs, 'log', '这里可以记录数学、政治、历史、地理的学习和刷题。')); break;
    case 'eggs': main.innerHTML = eggsView(); break;
    case 'settings': main.innerHTML = settingsView(); break;
    case 'focus': main.innerHTML = `<header class="focus-header between"><h1>安静专注</h1>${act('nav','回自习小屋','study')}</header><section class="focus-stage panel"><img class="stamp-cat" src="assets/${spriteForRoom()}.png" alt="陪学的大猫">${timerView()}</section><div class="spaced">${panel('小收音机', audioView())}</div>`; break;
  }
  updateBreathing();
  if (previousFocus) {
    const { id, action, value, change } = previousFocus;
    const candidates = document.querySelectorAll(action ? '[data-action]' : change ? '[data-change]' : '[id]');
    const match = [...candidates].find(el => id && el.id === id || value === el.dataset.value &&
      (action && action === el.dataset.action || change && change === el.dataset.change));
    match?.focus({preventScroll:true});
  }
  placeRoomEffects();
  placeRoomCat();
}
function catImage(cat, pose) {
  return `assets/cat-${cat.coat === 'black' ? '' : cat.coat + '-'}${pose}.png`;
}
function catPose(cat, route, now = Date.now()) {
  const gesture = catGestures.get(cat.id);
  if (gesture?.until > now) return gesture.pose;
  const normal = cat.id === 'original-cat' ? spriteForRoom().slice(4) : room === 'rest' ? 'sleep' : 'study';
  if (!route) return normal;
  const phase = (Math.floor(now / 950) + route.phase) % 17;
  if (route.walkUntil > now) {
    if (['amber','cloud','sleep-amber','sleep-cloud','moss','book'].includes(normal)) return normal.replace('sleep-','');
    return phase % 2 ? 'step' : 'study';
  }
  const idle = normal === 'study' ? {3:'paw',7:'blink',11:'ear',15:'tail'} :
    normal === 'sleep' ? {5:'sleep-breathe',12:'sleep-stretch'} : {};
  return idle[phase] || normal;
}
function roamSpot(old, count) {
  const others = [...catRoutes.values()].filter(route => route !== old);
  let point, best = -Infinity;
  for (let i = 0; i < 18; i++) {
    const x = (count > 4 ? 34 : 50) + Math.random() * (count > 4 ? 57 : 41);
    const y = 4 + Math.random() * 25;
    const gap = Math.min(100,...others.map(route => Math.hypot(x - route.x, (y - route.y) * .65)));
    const travel = old ? Math.hypot(x - old.x,(y - old.y) * .65) : 15;
    const score = gap + Math.min(14,travel) * .55;
    if (score > best) { best = score; point = {x,y}; }
  }
  return point;
}
function placeRoomCat() {
  const buttons = main.querySelectorAll('.room-cat');
  if (!buttons.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = Date.now();
  const cats = state.cattery.cats;
  const crowd = Math.max(.57,Math.min(1,Math.sqrt(5 / cats.length)));
  buttons.forEach((button,index) => {
    const cat = cats[index];
    let route = catRoutes.get(cat.id);
    if (!route) {
      const position = index === 0 ? {x:room === 'rest' ? 79 : 84, y:room === 'rest' ? 7 : 12} : roamSpot(null,cats.length);
      route = {...position, phase:index % 17, next:now + 9000 + Math.random() * 12000, walkUntil:0, left:false};
      catRoutes.set(cat.id,route);
    } else if (!still && now >= route.next) {
      const position = roamSpot(route,cats.length);
      route.left = position.x > route.x;
      Object.assign(route,position,{next:now + 9000 + Math.random() * 18000, walkUntil:now + 2000});
    }
    button.style.setProperty('--cat-x', route.x + '%');
    button.style.setProperty('--cat-floor', route.y + '%');
    button.style.setProperty('--cat-layer', 32 - Math.floor(route.y));
    button.style.setProperty('--crowd-scale', crowd);
    button.dataset.walking = String(!still && route.walkUntil > now);
    button.dataset.flipped = String(route.left);
    button.classList.toggle('growing',catGestures.get(cat.id)?.growth === true && catGestures.get(cat.id).until > now);
    const picture = button.querySelector('img');
    const target = catImage(cat,catPose(cat,still ? null : route,now));
    if (picture.getAttribute('src') !== target) picture.src = target;
  });
}
function placeRoomEffects() {
  const frame = document.querySelector('.room-frame');
  if (!frame) return;
  const art = frame.querySelector('.art-stage');
  const w = art.clientWidth, h = art.clientHeight;
  const scale = Math.max(w / 1672, h / 941);
  const [x,y] = room === 'rest' ? [964,529] : [1509,478];
  frame.style.setProperty('--effect-x', (art.offsetLeft + (w - 1672 * scale) * .5 + x * scale) + 'px');
  frame.style.setProperty('--effect-y', (art.offsetTop + (h - 941 * scale) * .58 + y * scale) + 'px');
  frame.style.setProperty('--art-scale', scale);
}
window.addEventListener('resize', placeRoomEffects);

function openDialog(title, body, callback = null, submit = '保存', footer = '') {
  if (dialog.open) dialog.close();
  dialogSubmit = callback;
  dialog.innerHTML = `<form class="fields" novalidate><header class="between"><h2 id="dialog-title">${title}</h2>${act('close-dialog','×','','plain square','aria-label="关闭"')}</header>
    ${body}<p class="fine" id="dialog-error" role="status" hidden></p><footer class="between spaced"><div class="row">${footer}</div><div class="row">
    ${callback ? act('close-dialog','取消') + `<button class="button primary" type="submit">${submit}</button>` : ''}</div></footer></form>`;
  dialog.showModal();
  dialog.querySelector('input:not([type=hidden]),textarea,select,button')?.focus();
}
function confirmBox(title, message, callback, label = '确认') {
  openDialog(title, `<p>${esc(message)}</p>`, callback, label);
}
function mustText(data, key, message) {
  const value = String(data.get(key) || '').trim();
  if (!value) throw new Error(message);
  return value;
}
function commit() { save(); render(); }
function upsert(records, item) {
  const idx = records.findIndex(row => row.id === item.id);
  if (idx < 0) records.push(item);
  else records[idx] = item;
}
function removeRecord(name, uid, title) {
  confirmBox('删除这条记录？', title, () => {
    state[name] = state[name].filter(item => item.id !== uid);
    if (name === 'ownMaterials') state.favorites = state.favorites.filter(fav => fav !== uid);
    commit();
  }, '删除');
}
function toggleIn(list, item) {
  const index = list.indexOf(item);
  if (index >= 0) list.splice(index, 1);
  else list.push(item);
}

function taskDialog(uid) {
  const previous = state.tasks.find(task => task.id === uid);
  const task = previous || { subject:'语文', title:'', day:selectedDay, minutes:'', time:'' };
  const footer = previous ? act('postpone', '顺延一天', uid) + act('move-task', '上移', uid, 'button', 'data-delta="-1"') +
    act('move-task', '下移', uid, 'button', 'data-delta="1"') + act('remove-task', '删除', uid) : '';
  openDialog(previous ? '编辑任务' : '添加任务',
    field('事项', 'title', task.title, 'text', 'required maxlength="150"') + choices('科目','subject',subjects,task.subject) +
    `<div class="fields half">${field('日期','day',task.day,'date','required')}${field('时间（选填）','time',task.time,'time')}${field('预估分钟（选填）','minutes',task.minutes,'number','min="0" max="600"')}</div>`,
    data => {
      const title = mustText(data, 'title', '先写一件要做的事。');
      const day = mustText(data, 'day', '选一个日期。');
      upsert(state.tasks,{id:previous?.id || id(), done:!!previous?.done, title, day, time:data.get('time'), minutes:data.get('minutes') ? limit(data.get('minutes'),0,600) : '', subject:data.get('subject')});
      selectedDay = day;
      commit();
    }, '保存', footer);
}
function moveTask(uid, delta) {
  const task = state.tasks.find(row => row.id === uid);
  const siblings = state.tasks.filter(row => row.day === task?.day);
  const i = siblings.indexOf(task);
  const other = siblings[i + delta];
  if (!other) return;
  const a = state.tasks.indexOf(task), b = state.tasks.indexOf(other);
  [state.tasks[a], state.tasks[b]] = [state.tasks[b],state.tasks[a]];
  commit();
}
function planDialog(uid) {
  const old = state.schedule.find(plan => plan.id === uid);
  openDialog(old ? '修改方案名' : '新建作息方案', field('方案名称','name',old?.name,'text','maxlength="45" required'),
    data => {
      const name = mustText(data,'name','给这个方案起个名字。');
      const plan = { id: old?.id || id(), items: old?.items || [], name };
      upsert(state.schedule,plan);
      state.planId = plan.id;
      unlock('plan-sheet');
      commit();
    });
}
function scheduleDialog(uid) {
  const plan = activePlan();
  if (!plan) return;
  const old = entries(plan.items).find(item => item.id === uid);
  const item = old || {};
  const days = planDays.map((day,i) => `<label class="inline"><input type="checkbox" name="days" value="${i}"${checked(item.days?.includes(i))}>${day}</label>`).join('');
  openDialog(old ? '编辑作息' : '添加作息',
    field('事项','title',item.title,'text','maxlength="140" required') +
    `<div class="fields half">${field('开始时间','start',item.start,'time','required')}${field('结束时间（选填）','end',item.end,'time')}</div>
    <div><p class="fine">重复日（全部留空表示每天）</p><div class="row">${days}</div></div>
    <label class="inline"><input name="alert" type="checkbox"${checked(item.alert)}>开始时轻轻提醒</label>` +
    choices('提醒方式','style',[['silent','静音提示'],['tone','提示与轻音']],item.style || 'silent'),
    data => {
      const title = mustText(data,'title','先写下这个作息事项。');
      const start = mustText(data,'start','选一个开始时间。');
      upsert(plan.items,{id: old?.id || id(), start, end: data.get('end'), title, days: data.getAll('days').map(Number), alert:data.has('alert'), style:data.get('style')});
      commit();
    }, '保存', old ? act('delete-schedule','删除条目',uid) : '');
}
function recordDialog(kind, uid) {
  const registry = {
    diary: ['diary','情绪日记','日记',[...moods,'低落','安心']],
    note: ['notes','英语记录','笔记',englishNoteTypes],
    log: ['logs','学习记录','记录',subjects.slice(2)]
  };
  const [list,title,short,options] = registry[kind];
  const old = state[list].find(item => item.id === uid);
  const item = old || {};
  const fields = field('日期','day',item.day || today(),'date','required') +
    choices(kind === 'diary' ? '心情' : kind === 'note' ? '类型' : '科目','type',options,item.type || item.subject || (kind === 'diary' && state.moods[today()]) || options[0]) +
    (kind === 'note' ? field('标题（选填）','title',item.title,'text','maxlength="120"') : '') +
    (kind === 'log' ? `<div class="fields half">${field('题量（选填）','count',item.count,'number','min="0" max="1000"')}${field('用时（选填，分钟）','minutes',item.minutes,'number','min="0" max="1440"')}</div>` : '') +
    area(kind === 'diary' ? '想写的一句话' : kind === 'note' ? '记录内容' : '随手记', 'body', item.body, 'maxlength="4000"');
  openDialog(title, fields, data => {
    const day = mustText(data,'day','选一个日期。');
    const body = data.get('body').trim();
    const type = data.get('type');
    if (!body && (kind !== 'log' || !data.get('minutes') && !data.get('count'))) throw new Error('写一点内容就可以保存。');
    const record = { id: old?.id || id(), day, body, created: old?.created || new Date().toISOString() };
    if (kind === 'log') Object.assign(record, { subject:type, title:body || '学习打卡', minutes:limit(data.get('minutes'),0,1440), count:limit(data.get('count'),0,1000) });
    else Object.assign(record, { type, title:data.get('title')?.trim() || '' });
    upsert(state[list], record);
    if (kind === 'diary') {
      unlock('diary');
      if (type === '低落') pingCat('', '先陪你坐一会儿。');
    }
    if (kind === 'log') { state.daysWorked[day] = true; checkEggs(); }
    commit();
  }, '保存', old ? act('remove-record','删除' + short,list, 'button', `data-id="${esc(uid)}"`) : '');
}
function ownMaterialDialog(uid) {
  const old = state.ownMaterials.find(row => row.id === uid);
  const item = old || {};
  openDialog(old ? '编辑我的素材' : '记一条素材',
    area('正文','body',item.body,'maxlength="8000" required') + field('标题（选填）','title',item.title,'text','maxlength="120"') +
    field('主题标签（用逗号分隔）','tags',item.tags?.join('，'),'text','maxlength="180"') +
    field('出处（选填）','source',item.source,'text','maxlength="350"') + area('写作想法（选填）','tip',item.tip,'maxlength="3000"'), data => {
      const body = mustText(data,'body','填一点正文，就可以保存。');
      const tags = [...new Set(data.get('tags').split(/[，,、]/).map(x => x.trim()).filter(Boolean))].slice(0,20);
      upsert(state.ownMaterials,{id:old?.id || id(),own:true,body,tags,title:data.get('title').trim(),source:data.get('source').trim(),tip:data.get('tip').trim()});
      materialFilter = '我的';
      unlock('own-ink');
      commit();
    }, '保存', old ? act('remove-record','删除这条','ownMaterials','button',`data-id="${esc(uid)}"`) : '');
}
function timerDialog() {
  openDialog('番茄钟时长', field('专注（分钟）','focus',state.settings.focus,'number','min="1" max="180" required') +
    field('休息（分钟）','rest',state.settings.rest,'number','min="1" max="120" required'), data => {
    state.settings.focus = limit(data.get('focus'),1,180,25);
    state.settings.rest = limit(data.get('rest'),1,120,5);
    if (timer.status === 'ready' || timer.status === 'finished') timer.choose(timer.stage);
    commit();
  });
}

function materialOfDay() {
  const detailed = library.materials.filter(card => card.detail);
  const selection = detailed.length ? detailed : library.materials;
  const materialCount = selection.length;
  if (!materialCount) return null;
  const day = gapDays('2026-01-01',today());
  const pos = (day + Number(state.materialOffset[today()] || 0)) % materialCount;
  return selection[(pos + materialCount) % materialCount];
}
function markMaterialRead() {
  if (!state.settings.material || !materialOfDay()) return;
  if (!state.materialViews[today()]) { state.materialViews[today()] = true; checkEggs(); save(); }
}
function wordBegin(mode) {
  const counts = state.learned[today()] || {};
  const cap = mode === 'new' ? limit(state.settings.newWords,0,150,10) : limit(state.settings.reviews,0,250,15);
  const remaining = Math.max(0, cap - (counts[mode]?.length || 0));
  const rows = mode === 'new' ? library.words.filter(item => !item.lookupOnly && !Object.hasOwn(state.words,item.word)) :
    library.words.filter(item => !item.lookupOnly && Object.hasOwn(state.words,item.word) && state.words[item.word].due <= today() && !counts.review?.includes(item.word))
      .sort((a,b) => state.words[a.word].due.localeCompare(state.words[b.word].due));
  queue = { words: rows.slice(0,remaining), mode, index:0, reveal:false };
  render();
}
function gradeWord(grade) {
  const word = queue.words[queue.index];
  if (!word || !['认识','模糊','不会'].includes(grade)) return;
  state.words[word.word] = wordProgress(state.words[word.word],grade,today());
  const counts = state.learned[today()] ||= { new:[], review:[] };
  if (!counts[queue.mode].includes(word.word)) counts[queue.mode].push(word.word);
  state.daysWorked[today()] = true;
  checkEggs();
  save();
  nextWord();
}
function nextWord() {
  queue.index += 1;
  queue.reveal = false;
  render();
  main.querySelector('[data-action=reveal]')?.focus({preventScroll:true});
}
function markPoem(kind, key) {
  const row = state.poems[currentPoem] ||= poemProgress('未背',today());
  toggleIn(row[kind], key);
  if (row[kind].includes(key)) unlock('poem-note');
  commit();
}
function wordDetail(wordKey) {
  const word = library.words.find(item => item.word === wordKey);
  if (!word) return;
  openDialog(`<span lang="en">${esc(word.word)}</span>`, `<p class="fine">${tag(word.level)} ${esc(word.ipa)}</p><p class="book-page">${esc(word.meaning)}</p>
    ${word.sense ? `<p>熟词生义　${esc(word.sense)}</p>` : ''}${word.example ? `<p lang="en">${esc(word.example)}</p><p class="fine">${esc(word.source)}</p>` : ''}`);
}
function unlock(key) {
  if (state.unlocks[key]) return false;
  state.unlocks[key] = today();
  return true;
}
function streak(history, n) {
  return Array.from({length:n},(_,i) => !!history[shiftDay(today(),-i)]).every(Boolean);
}
function checkEggs() {
  const days = gapDays(today(),state.settings.exam);
  if (Number.isFinite(days) && [0,1,7,30,100].includes(days)) unlock('exam');
  if (streak(state.daysWorked,3)) unlock('steps');
  if (streak(state.learned,3)) unlock('words');
  if (streak(state.materialViews,3)) unlock('ink');
  if ([...new Set([...Object.keys(state.daysWorked), ...Object.keys(state.daysRested)])].length >= 7) unlock('cycle');
  if (state.schedule.length) unlock('plan-sheet');
  if (state.favorites.length) unlock('first-favorite');
  if (state.ownMaterials.length) unlock('own-ink');
  if (Object.values(state.poems).some(entry => entry?.lines?.length || entry?.chars?.length)) unlock('poem-note');
  const d = getDate(today());
  const solar = [[1,5],[1,20],[2,4],[2,19],[3,5],[3,20],[4,5],[4,20],[5,5],[5,21],[6,5],[6,21],[7,7],[7,23],[8,7],[8,23],[9,7],[9,23],[10,8],[10,23],[11,7],[11,22],[12,7],[12,22]];
  if (solar.some(([m,k]) => d.getMonth() + 1 === m && Math.abs(d.getDate() - k) <= 1)) unlock('season');
}
function eggDetail(key) {
  const badge = badges.find(row => row[0] === key);
  if (!badge || !state.unlocks[key]) return;
  const [,title,, ,sprite,text] = badge;
  const portrait = sprite || eggImage(key, sprite);
  openDialog(esc(title), `<img src="assets/${portrait}.png" class="stamp-cat" alt=""><p>${esc(text)}</p><p class="fine">${esc(state.unlocks[key])}</p>`,
    null, '', sprite ? act('outfit','让大猫试试',sprite) : '');
}
function discover(key) {
  if (key !== 'shelf' && key !== 'hearth') return;
  if (unlock(key)) save();
  eggDetail(key);
}
function petTouch(catId,node) {
  if (!state.cattery.cats.some(cat => cat.id === catId)) return;
  node.classList.remove('bounce');
  requestAnimationFrame(() => node.classList.add('bounce'));
  const gesture = {pose:room === 'rest' ? 'sleep-meow' : 'meow', until:Date.now() + 620};
  catGestures.set(catId,gesture);
  placeRoomCat();
  setTimeout(() => {
    if (catGestures.get(catId) === gesture) {
      catGestures.delete(catId);
      placeRoomCat();
    }
  }, 640);
  pingCat('pet');
  if (state.settings.catSound) {
    if (host) post('sound-meow');
    else new Audio('assets/windows-audio/meow.wav').play().catch(() => {});
  }
  if (room === 'rest' && ++petTouches === 3) {
    unlock('hidden');
    save();
    notify('大猫蹭了一下你的手。');
  }
}
function updateCatDen(message = '') {
  const content = dialog.open ? dialog.querySelector('#cat-den-content') : null;
  if (!content) return;
  const active = content.contains(document.activeElement) ? document.activeElement.dataset : null;
  const focused = active && {action:active.action,value:active.value,food:active.food};
  content.innerHTML = catDenView();
  if (focused) {
    const button = [...content.querySelectorAll('button:not(:disabled)')].find(node => node.dataset.action === focused.action &&
      node.dataset.value === focused.value && node.dataset.food === focused.food);
    (button || dialog.querySelector('[data-action="close-dialog"]'))?.focus({preventScroll:true});
  }
  if (message) dialog.querySelector('#cat-den-feedback').textContent = message;
}
function claimFood(food) {
  if (!claimCatFood(state.cattery,food)) return;
  save();
  updateCatDen(`食物篮里多了 1 份${catFoods[food]}。`);
}
function feedRoomCat(catId,food) {
  const den = state.cattery;
  const result = feedCatteryCat(den,catId,food);
  if (!result) return;
  const {cat,kitten,grew} = result;
  const name = catName(cat,den.cats.indexOf(cat));
  if (grew) {
    const gesture = {pose:room === 'rest' ? 'sleep-stretch' : 'paw', until:Date.now() + 1700, growth:true};
    catGestures.set(catId,gesture);
  }
  commit();
  const message = kitten ? `来了一只${catCoats[kitten.coat]}幼猫。它会和大家一起在小屋里玩。` :
    grew ? `${name}伸了个懒腰，长到第 ${catStage(cat)} 阶段了。` : `${name}吃了一份${catFoods[food]}。`;
  updateCatDen(message);
}
function changeStage(stage) {
  if (stage === timer.stage) return;
  const choose = () => { timer.choose(stage); if (stage === 'rest') fireOn = true; render(); sendTimer(); };
  if (['running','paused'].includes(timer.status)) confirmBox('切换计时？','这一段计时会结束。',choose,'切换');
  else choose();
}
function toggleTimer() {
  if (timer.tick()) { finishTimer(); updateTimer(); return; }
  timer.toggle();
  if (timer.status === 'running') fireOn = timer.stage === 'rest';
  render();
  pingCat();
  sendTimer();
}
function finishTimer() {
  if (timer.stage === 'rest') {
    fireOn = false;
    state.daysRested[today()] = true;
    unlock('first-rest');
  } else {
    state.daysWorked[today()] = true;
    state.logs.push({ id:id(), day:today(), created:new Date().toISOString(), title:'安静专注', subject:'专注', minutes:Math.round(timer.total / 60) });
    state.cattery.focusSeconds += timer.total;
    unlock('first-focus');
  }
  checkEggs();
  save();
  updateCatDen();
  document.querySelector('.ember')?.classList.toggle('out', !fireOn);
  notify(timer.stage === 'rest' ? '休息时间到了。想再坐一会儿也可以。' : '这一段结束了。接下来的时间，你自己安排。', true);
  pingCat();
}
function updateTimer() {
  const key = `${timer.status}|${timer.stage}|${timer.remaining}|${timer.total}`;
  if (key === lastTickDisplay) return;
  lastTickDisplay = key;
  document.querySelectorAll('[data-time]').forEach(node => { node.textContent = formatTime(timer.remaining); });
  document.querySelectorAll('[data-phase-text]').forEach(node => { node.textContent = timerLabel(); });
  document.querySelectorAll('[data-meter]').forEach(node => { node.max = timer.total; node.value = timer.total - timer.remaining; });
  const label = timer.status === 'running' ? '暂停' : timer.status === 'paused' ? '继续' : '开始';
  document.querySelectorAll('[data-timer-button]').forEach(node => { node.textContent = label; });
  const lamp = document.querySelector('.desk-lamp');
  if (lamp) lamp.dataset.lit = String(deskLampLit());
  sendTimer();
}

const savedSoundscapes = () => state.soundPresets.filter(preset => preset.room === room);
function applySoundscape(key) {
  const preset = key === soundscapeDefaults[room].id ? soundscapeDefaults[room] : savedSoundscapes().find(item => item.id === key);
  if (!preset) return;
  for (const channel of ['ambient','music']) {
    state.settings[volumeKey(channel)] = limit(preset[channel + 'Volume'],0,100,volumeForRoom(channel));
    const kind = roomTracks[room][channel].find(([value]) => value === preset[channel])?.[0] || null;
    ambience[channel].play(kind);
  }
  if (dialog.querySelector('#saved-soundscapes') && dialog.open) dialog.close();
  commit();
}
function saveSoundscape() {
  if (!ambience.ambient.kind && !ambience.music.kind) { notify('先选一段声音，再保存这套搭配。'); return; }
  openDialog('保存声音搭配', field('搭配名称','name','','text','required maxlength="28" placeholder="例如，晚自习的雨"'), form => {
    const name = String(form.get('name')).trim();
    if (!name) throw new Error('给这套声音起个名字。');
    state.soundPresets.push({ id:id(), room, name, ambient:ambience.ambient.kind, music:ambience.music.kind,
      ambientVolume:volumeForRoom('ambient'), musicVolume:volumeForRoom('music') });
    commit();
  });
}
function showSoundscapes() {
  const presets = savedSoundscapes().map(preset => `<div class="between soundscape-row"><strong>${esc(preset.name)}</strong><div class="row">${act('apply-mix','播放',preset.id,'button',`aria-label="播放 ${esc(preset.name)}"`)}${act('remove-mix','删除',preset.id,'button',`aria-label="删除 ${esc(preset.name)}"`)}</div></div>`).join('');
  openDialog('我的声音搭配', `<div id="saved-soundscapes">${presets || empty('在小收音机里选好声音，就可以保存一份搭配。')}</div>`);
}

function newPuzzle(scene) {
  const tiles = Array.from({length:9}, (_,i) => i);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  if (tiles.every((value,i) => value === i)) [tiles[0], tiles[1]] = [tiles[1], tiles[0]];
  puzzle = { scene, tiles, selected:null, preview:false };
}
function openPuzzle() {
  if (!puzzle) newPuzzle('rest');
  openDialog('像素拼图', '<div id="puzzle-content"></div>');
  drawPuzzle('puzzle-scene',puzzle.scene);
}
function drawPuzzle(action, value) {
  const content = dialog.querySelector('#puzzle-content');
  if (!content) return;
  content.innerHTML = puzzleView();
  [...content.querySelectorAll(`[data-action="${action}"]`)].find(node => node.dataset.value === String(value))?.focus({preventScroll:true});
}
function selectPuzzleTile(value) {
  const index = Number(value);
  if (!puzzle || !Number.isInteger(index) || index < 0 || index >= puzzle.tiles.length || puzzle.tiles.every((tile,i) => tile === i)) return;
  const first = puzzle.selected;
  if (first === null) puzzle.selected = index;
  else {
    if (first !== index) [puzzle.tiles[first], puzzle.tiles[index]] = [puzzle.tiles[index], puzzle.tiles[first]];
    puzzle.selected = null;
  }
  if (puzzle.tiles.every((tile,i) => tile === i)) drawPuzzle('puzzle-restart','');
  else drawPuzzle('puzzle-tile',index);
}
function updateBreathing() {
  const circle = document.querySelector('#breath-circle');
  if (!circle) return;
  if (breathing && Date.now() - breathing >= 12000 && unlock('one-breath')) save();
  const elapsed = breathing ? ((Date.now() - breathing) / 1000) % 12 : 0;
  const phase = !breathing ? '' : elapsed < 4 ? 'in' : elapsed < 6 ? 'hold' : 'out';
  if (lastBreath === phase && circle.dataset.phase === phase) return;
  lastBreath = phase;
  circle.dataset.phase = phase;
  document.querySelector('#breath-label').textContent = { in:'慢慢吸气', hold:'稍停一下', out:'轻轻呼气', '':'慢一点' }[phase];
}
function notifications() {
  if (!initial || view === 'welcome') return;
  const now = new Date(), key = today();
  const time = [now.getHours(),now.getMinutes()].map(k => String(k).padStart(2,'0')).join(':');
  const mark = key + time;
  if (lastCheck === mark) return;
  lastCheck = mark;
  if (timer.status === 'running' && timer.stage === 'focus' || view === 'focus') return;
  const plan = activePlan();
  if (plan) {
    const due = scheduleForDay(plan, key).filter(item => item.start === time && item.alert && !emitted.has(key + item.id));
    if (due.length) {
      for (const item of due) emitted.add(key + item.id);
      notify(due.length === 1 ? '到这个时间了：' + due[0].title : '这个时间安排了：' + due.map(item => item.title).join('、'), true, due.some(item => item.style === 'tone'));
      return;
    }
  }
  if (state.settings.weeklyPrompt && now.getDay() === 0 && time === '19:00') notify('有空的话，可以写两句英语作文。',true);
}

const actions = {
  nav: next => goto(next),
  welcome: enterCabin,
  'skip-opening': finishOpening,
  'cat-den': () => {
    openDialog('大猫的猫窝','<div id="cat-den-feedback" class="cat-den-feedback fine" role="status"></div><div id="cat-den-content"></div>');
    updateCatDen();
  },
  'claim-cat-food': claimFood,
  'feed-cat': (catId,node) => feedRoomCat(catId,node.dataset.food),
  dismiss: () => { toast.hidden = true; },
  'close-dialog': () => dialog.close(),
  'start-timer': toggleTimer, 'reset-timer': () => { timer.choose(timer.stage); render(); sendTimer(); },
  stage: changeStage, 'timer-settings': timerDialog,
  noise: value => { ambience.start(value); render(); },
  'stop-mix': () => { ambience.stop(); render(); },
  'apply-mix': applySoundscape,
  'save-mix': saveSoundscape,
  'show-mixes': showSoundscapes,
  'remove-mix': key => {
    const preset = savedSoundscapes().find(item => item.id === key);
    if (preset) confirmBox('删除声音搭配？', '这套搭配会从收藏里移除。', () => {
      state.soundPresets = state.soundPresets.filter(item => item.id !== key);
      commit();
    },'删除');
  },
  puzzle: openPuzzle,
  'puzzle-tile': selectPuzzleTile,
  'puzzle-scene': value => {
    if (['study','rest'].includes(value) && puzzle.scene !== value) newPuzzle(value);
    drawPuzzle('puzzle-scene',value);
  },
  'puzzle-preview': () => { puzzle.preview = !puzzle.preview; drawPuzzle('puzzle-preview',''); },
  'puzzle-restart': () => { newPuzzle(puzzle.scene); drawPuzzle('puzzle-tile',0); },
  'sound-test': () => {
    if (host) post('sound-test');
    else {
      const cue = new Audio('assets/windows-audio/sound-test.wav');
      cue.volume = .70;
      cue.play().catch(() => notify('试音没有启动。请检查声音输出。'));
    }
  },
  breath: () => {
    breathing = breathing ? 0 : Date.now();
    if (breathing && linkedMood()) { unlock('breathe'); save(); }
    render();
    document.querySelector('[data-breath-button]')?.focus({preventScroll:true});
  },
  pet: petTouch,
  mood: value => {
    state.moods[today()] = value;
    commit();
    pingCat('', ['疲惫','烦躁'].includes(value) ? '累了的话，壁炉旁可以坐一会儿。' : '');
  },
  day: step => { selectedDay = Number(step) ? shiftDay(selectedDay,Number(step)) : today(); render(); },
  task: taskDialog,
  postpone: uid => {
    const task = state.tasks.find(item => item.id === uid);
    if (!task) return;
    task.day = shiftDay(task.day,1);
    unlock('gentle-postpone');
    dialog.close();
    commit();
    notify('这件事移到 ' + task.day + ' 了。');
  },
  'move-task': (uid, node) => { moveTask(uid,Number(node.dataset.delta)); dialog.close(); },
  'remove-task': uid => removeRecord('tasks',uid,'从任务日历移除这件事。'),
  plan: planDialog,
  'select-plan': uid => { state.planId = uid; commit(); },
  'delete-plan': uid => removeRecord('schedule',uid,'这个方案里的条目会一起删除。'),
  schedule: scheduleDialog,
  'delete-schedule': uid => confirmBox('删除作息条目？','这个时间的提醒也会移除。',() => { const plan = activePlan(); plan.items = plan.items.filter(item => item.id !== uid); commit(); },'删除'),
  log: uid => recordDialog('log',uid),
  'diary-entry': uid => recordDialog('diary',uid),
  'english-note': uid => recordDialog('note',uid),
  'remove-record': (list,node) => removeRecord(list,node.dataset.id,'这条记录会从列表中移除。'),
  'filter-note': value => { noteFilter = value; render(); },
  'en-tab': value => { englishTab = value; render(); },
  'word-start': wordBegin, reveal: () => { queue.reveal = true; render(); main.querySelector('[data-action=grade]')?.focus({preventScroll:true}); },
  'skip-word': nextWord, grade: gradeWord, 'word-detail': wordDetail,
  'cn-tab': value => { chineseTab = value; if (view !== 'chinese') goto('chinese'); else { if (value === 'materials') markMaterialRead(); render(); } },
  'open-poem': value => { currentPoem = value; poemHidden = false; poemEdit = ''; render(); },
  'hide-poem': () => { poemHidden = !poemHidden; render(); },
  'poem-edit': mode => { poemEdit = poemEdit === mode ? '' : mode; render(); },
  'poem-grade': grade => {
    state.poems[currentPoem] = poemProgress(grade,today(),state.poems[currentPoem]);
    state.daysWorked[today()] = true;
    checkEggs();
    commit();
  },
  'mark-line': value => markPoem('lines', Number(value)),
  'mark-char': value => markPoem('chars',value),
  'replace-material': () => { state.materialOffset[today()] = (state.materialOffset[today()] || 0) + 1; markMaterialRead(); commit(); },
  'toggle-material': () => { state.settings.material = !state.settings.material; commit(); },
  favorite: value => { toggleIn(state.favorites,value); if (state.favorites.includes(value)) unlock('first-favorite'); commit(); },
  'own-material': ownMaterialDialog,
  'material-open': uid => {
    const card = library.materials.find(row => row.id === uid);
    if (!card) return;
    openDialog(esc(card.title), materialSummary(card, true));
  },
  'more-materials': () => { materialLimit += 12; render(); },
  source: url => {
    if (!library.materials.some(item => item.source?.endsWith(url))) return;
    if (host) post('source', { url });
    else window.open(url, '_blank', 'noopener,noreferrer');
  },
  egg: eggDetail,
  discover,
  'egg-filter': value => {
    if (value !== '全部' && !Object.hasOwn(eggGroups,value)) return;
    eggFilter = value;
    render();
  },
  outfit: sprite => { state.outfit = sprite; dialog.close(); commit(); pingCat('hop'); },
  backup: () => {
    if (host) post('backup', { state });
    else {
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
      a.href = url;
      a.download = '大猫小屋-备份-' + today() + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url),2000);
    }
  },
  restore: () => confirmBox('从备份恢复？','恢复会用备份里的记录替换当前记录。系统会先在本机留一份恢复前的记录。',() => {
    if (host) post('restore');
    else notify('请在 Windows 应用中恢复备份。');
  },'选择备份')
};

document.addEventListener('click', event => {
  const node = event.target.closest('button[data-action]');
  if (node && Object.hasOwn(actions,node.dataset.action)) actions[node.dataset.action](node.dataset.value,node);
});
dialog.addEventListener('submit', event => {
  event.preventDefault();
  if (!dialogSubmit) return;
  const form = event.target;
  if (!form.reportValidity()) return;
  try {
    dialogSubmit(new FormData(form));
    dialog.close();
  } catch (error) {
    const notice = dialog.querySelector('#dialog-error');
    notice.hidden = false;
    notice.textContent = error.message;
  }
});
document.addEventListener('change', event => {
  const element = event.target;
  const key = element.dataset.value;
  if (element.dataset.change === 'task-done') {
    const task = state.tasks.find(item => item.id === key);
    if (!task) return;
    task.done = element.checked;
    if (task.done) { state.daysWorked[today()] = true; unlock('first'); checkEggs(); }
    commit();
    if (task.done) {
      pingCat('hop');
      document.querySelector('.room-cat')?.classList.add('bounce');
    }
  } else if (element.dataset.change === 'setting') {
    const ranges = { focus:[1,180], rest:[1,120], newWords:[0,150], reviews:[0,250], petScale:[50,175], petOpacity:[25,100] };
    if (!Object.hasOwn(state.settings,key)) return;
    if (element.type === 'checkbox') state.settings[key] = element.checked;
    else if (ranges[key]) state.settings[key] = limit(element.value,...ranges[key]);
    else if (key === 'exam') state.settings.exam = element.value;
    if (['focus','rest'].includes(key) && timer.status === 'ready') timer.choose(timer.stage);
    save();
    syncHost();
  } else if (element.dataset.change === 'day' && element.value) { selectedDay = element.value; render(); }
  else if (element.dataset.change === 'poem-due') { poemDue = element.checked; render(); }
  else if (element.dataset.change === 'material-filter') { materialFilter = element.value; materialLimit = 12; render(); }
  else if (element.dataset.change === 'volume') save();
});
document.addEventListener('input', event => {
  const element = event.target;
  if (element.dataset.change === 'volume') {
    const channel = element.dataset.channel === 'music' ? 'music' : 'ambient';
    state.settings[volumeKey(channel)] = limit(element.value,0,100);
    ambience[channel].volume();
    ambience.indicator();
  }
  const type = element.dataset.live;
  if (type && Object.hasOwn(query,type)) {
    query[type] = element.value;
    if (type === 'material') materialLimit = 12;
    document.querySelector('#' + type + '-results').innerHTML = { word:wordResults, poem:poemList, material:materialResults }[type]();
  }
});
let draggedTask = '', draggedSchedule = '';
document.addEventListener('dragstart', event => {
  const item = event.target.closest('[data-task]');
  const schedule = event.target.closest('[data-schedule]');
  if (schedule) {
    draggedSchedule = schedule.dataset.schedule;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain',draggedSchedule);
    return;
  }
  if (!item) return;
  draggedTask = item.dataset.task;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain',draggedTask);
});
document.addEventListener('dragover', event => {
  if (draggedTask && event.target.closest('[data-task]') || draggedSchedule && event.target.closest('[data-schedule]')) event.preventDefault();
});
document.addEventListener('drop', event => {
  const slot = event.target.closest('[data-schedule]')?.dataset.schedule;
  if (draggedSchedule && slot) {
    event.preventDefault();
    const items = entries(activePlan()?.items);
    const from = items.find(item => item.id === draggedSchedule);
    const to = items.find(item => item.id === slot);
    if (from && to && from !== to) {
      [from.start, to.start] = [to.start, from.start];
      [from.end, to.end] = [to.end, from.end];
      commit();
    }
    draggedSchedule = '';
    return;
  }
  const target = event.target.closest('[data-task]')?.dataset.task;
  if (!draggedTask || !target) return;
  event.preventDefault();
  const from = state.tasks.findIndex(item => item.id === draggedTask);
  const to = state.tasks.findIndex(item => item.id === target);
  if (from >= 0 && to >= 0 && from !== to) {
    const [item] = state.tasks.splice(from,1);
    state.tasks.splice(to,0,item);
    commit();
  }
  draggedTask = '';
});
document.addEventListener('dragend',() => { draggedTask = ''; draggedSchedule = ''; });
window.addEventListener('beforeunload', () => ambience.stop());

async function loadData() {
  const files = await Promise.allSettled(Object.keys(library).map(async key => {
    const response = await fetch('data/' + key + '.json');
    if (!response.ok) throw new Error(key);
    library[key] = await response.json();
  }));
  if (files.some(file => file.status === 'rejected')) notify('有些内置资料无法打开，请检查安装文件。');
  currentPoem = library.poems[0]?.id || '';
  if (initial) render();
}
function start(raw, showWelcome = true) {
  clearTimeout(openingTimeout);
  if (opening.open) opening.close();
  catRoutes.clear();
  catGestures.clear();
  state = makeState(raw);
  timer.choose('focus');
  lastDay = today();
  initial = true;
  goto(showWelcome ? 'welcome' : 'study');
  syncHost();
}
if (host) {
  host.addEventListener('message', event => {
    const message = event.data || {};
    if (message.type === 'loaded') start(message.state);
    else if (message.type === 'restored') { ambience.stop(); start(message.state, false); notify('已恢复本机记录。'); }
    else if (message.type === 'notice') notify(message.text);
    else if (message.type === 'sound-status') ambience.status(message.request, message.status);
    else if (message.type === 'pet-visibility') {
      state.settings.pet = view === 'welcome' ? !state.settings.pet : message.enabled;
      commit();
      syncHost();
    }
    else if (message.type === 'overlay-toggle') toggleTimer();
    else if (message.type === 'overlay-switch') goto(room === 'rest' ? 'study' : 'rest');
  });
  post('load');
} else {
  let data;
  try { data = JSON.parse(localStorage.getItem(previewKey)); } catch {}
  start(data);
}
loadData();
setInterval(() => {
  if (!initial) return;
  if (timer.tick()) finishTimer();
  updateTimer();
  updateBreathing();
  notifications();
  if (lastDay !== today()) {
    if (selectedDay === lastDay) selectedDay = today();
    lastDay = today();
    checkEggs();
    save();
    if (!dialog.open) render();
  }
},250);
setInterval(placeRoomCat,950);
