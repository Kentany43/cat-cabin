'use strict';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const act = (name, label, value = '', cls = 'button', extra = '') =>
  `<button type="button" class="${cls}" data-action="${name}" data-value="${esc(value)}" ${extra}>${label}</button>`;
const selectOptions = (list, selected) => list.map(option => {
  const [key, label] = typeof option === 'string' ? [option, option] : option;
  return `<option value="${esc(key)}"${String(key) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`;
}).join('');
const field = (title, name, value = '', type = 'text', extra = '') => `<label>${title}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const area = (title, name, value = '', extra = '') => `<label>${title}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`;
const choices = (title, name, options, selected, extra = '') => `<label>${title}<select name="${name}" ${extra}>${selectOptions(options, selected)}</select></label>`;
const checked = bool => bool ? ' checked' : '';
const tag = label => `<span class="tag">${esc(label)}</span>`;
const empty = label => `<p class="empty">${esc(label)}</p>`;
const panel = (title, inner, classes = '') => `<section class="panel ${classes}"><h2>${title}</h2>${inner}</section>`;
const heading = (title, detail = '', tools = '') => `<header class="title-section between"><div><h1>${title}</h1>${detail ? `<p class="muted">${detail}</p>` : ''}</div>${tools}</header>`;
const tabs = (action, options, selected) => `<div class="tabs">${options.map(([key, name]) => act(action, name, key, 'button', `aria-pressed="${key === selected}"`)).join('')}</div>`;
const originalBadges = [
  ['first', '纸边的爪印', '大猫听见了一声轻轻的纸响。', '完成一件计划里的小事。', 'cat-study', '今天这件事，已经做得很踏实。'],
  ['steps', '青苔领巾', '书桌边还留着一把椅子。', '在几个相邻的日子里留下学习记录。', 'cat-moss', '慢慢来，叶子也是一片一片长的。'],
  ['words', '翻页小铃', '旧书页折了一个角。', '连续几天翻一翻单词本。', 'cat-book', '记得住就留下，想不起来也可以再见面。'],
  ['ink', '暖纸书签', '书架腾出了一个小格。', '连续几天读一读作文素材。', 'cat-book', '珍藏素材　完整的论证常始于一个小问题。把意义写进细节，读者才看得见。'],
  ['breathe', '松软的猫窝', '火炉旁的软垫是空着的。', '觉得疲惫时，主动到休息区坐一坐。', 'cat-sleep', '愿意停一下，已经在照顾自己了。'],
  ['diary', '一封给自己的信', '日记本上停着一只猫爪。', '留下一句话，记下此刻的心情。', 'cat-sleep', '写下来的话，可以替你先放在这里。'],
  ['exam', '考前的一盏灯', '日历上有一格被轻轻圈起。', '在离高考很近的一天打开小屋。', 'cat-moss', '把该带的东西带好，剩下的慢慢来。'],
  ['cycle', '落下的碎阳光', '墙上日历自然翻过几页。', '留下记录满一周，再回小屋看看。', 'cat-study', '七天里有快有慢，都是走过的路。'],
  ['hidden', '窗边的秘密', '可以摸摸窗前的那只猫。', '在休息屋轻轻摸几次大猫。', 'cat-stretch', '那只猫想说，它也很喜欢这里。'],
  ['season', '日历上的节气', '日历里夹着一片叶子。', '在一次节气前后看看日历。', 'cat-moss', '天气有自己的时钟，你也可以有。']
];
const newBadges = [
  ['threshold', '小屋钥匙', '钥匙就放在门口。', '从大厅走进小屋。', '', '这是你的地方。什么时候回来，灯都能再亮起来。'],
  ['shelf', '猫爪书签', '书页上多出一枚小小的爪印。', '自习小屋的书架旁有一本靠歪的书。', '', '书页折个角，下次就从这儿读。'],
  ['hearth', '炉边的炭花', '木柴间还亮着几颗火星。', '凑近壁炉边看看。', '', '有时候，借一点别处的暖意也很好。'],
  ['rain-window', '窗边的小伞', '伞尖落下几滴水。', '在休息屋听一会儿雨。', '', '路上遇雨，可以等一等，也可以撑伞慢慢走。'],
  ['study-dial', '雾蓝领巾', '大猫围上一点窗外的颜色。', '打开自习小屋的环境声。', 'cat-cloud', '把音量调成刚刚能听见，空下来的地方都留给你。'],
  ['first-focus', '桌角的番茄', '番茄钟旁多了一颗小番茄。', '留出一小段时间专心做件事。', '', '刚才那一段时间，已经足够认真。'],
  ['first-rest', '歇脚的小月亮', '月亮在软垫上搁了一会儿。', '给自己留一段完整的休息。', '', '休息过的人，可以带着一点余力再出发。'],
  ['one-breath', '一口窗边风', '窗帘动了一下。', '跟着大猫做完一次呼吸。', '', '先慢慢吐气。等你缓过来，再决定下一步。'],
  ['first-favorite', '折好的心纸', '书架夹着一张叠好的纸。', '收藏一条你想留住的作文素材。', '', '喜欢的东西可以先收好，等想用的时候再打开。'],
  ['own-ink', '自己的墨滴', '小墨瓶有了一个归处。', '在素材书架按「记一条」。', '', '自己的观察，也值得和书里的故事排在一起。'],
  ['poem-note', '卷轴上的铅笔线', '薄薄的一道线托住了那句话。', '在古诗文卷轴留下一个标记。', '', '读到难处时，可以在那里多停一会儿。'],
  ['plan-sheet', '一页空白计划', '空纸上终于落下第一笔。', '写一份按你节奏来的作息。', '', '为手边的事留一个位置，日子就容易安排一点。'],
  ['gentle-postpone', '给明天的纸条', '明天的那格日历夹进一张便签。', '把一件来不及做的事顺延。', '', '今天能做多少就做多少。剩下的，可以放到一个合适的日子。'],
  ['winter', '焦糖围巾', '大猫有一条暖乎乎的围巾。', '冬天的时候，到壁炉旁坐坐。', 'cat-amber', '天冷的时候，先把围巾围好。']
];
const badges = [...originalBadges, ...newBadges];
const eggGroups = {
  '小屋探索': ['threshold','shelf','hearth','hidden','rain-window'],
  '学习片段': ['first','steps','words','ink','first-focus','first-favorite','own-ink','poem-note','plan-sheet'],
  '照顾自己': ['breathe','diary','first-rest','one-breath','gentle-postpone'],
  '季节和大猫': ['exam','cycle','season','study-dial','winter']
};

function eggImage(key, sprite) {
  return newBadges.some(row => row[0] === key) ? 'egg-' + key : sprite;
}

function navView() {
  const nav = (key, name) => act('nav', `<img class="nav-icon" src="assets/nav-${key}.png" alt=""><span>${name}</span>`, key, 'nav-item', view === key ? 'aria-current="page"' : '');
  return `<div class="brand"><img src="assets/cat-study.png" alt=""><b>大猫大猫教教教</b></div>
  <nav class="nav rooms" aria-label="房间">${nav('study', '自习小屋')}${nav('rest', '壁炉休息屋')}</nav>
  ${room === 'study' ? `<nav class="nav" aria-label="自习功能">${nav('plans', '作息计划')}${nav('english', '英语单词本')}${nav('chinese', '语文积累')}${nav('logs', '学习记录')}</nav>` : `<nav class="nav" aria-label="休息功能">${nav('diary', '情绪日记')}</nav>`}
  <nav class="nav bottom" aria-label="小屋其他功能">${nav('eggs', '彩蛋图鉴')}${nav('settings', '设置')}<p class="shortcut">Ctrl + Alt + M　显示或隐藏大猫</p></nav>`;
}

function welcomeView() {
  return `<section class="welcome" aria-labelledby="welcome-title">
    <div class="welcome-portal">
      <div class="welcome-window">
        <img class="welcome-scene" src="assets/study.png" alt="">
        <img class="welcome-cat" src="assets/cat-study.png" alt="">
      </div>
      <div class="welcome-plaque">
        <h1 id="welcome-title">大猫大猫教教教</h1>
        <p>今天也给自己留一点安静的时间。</p>
        ${act('welcome', '走进小屋', '', 'button primary welcome-enter')}
      </div>
    </div>
  </section>`;
}

function roomFrame(which) {
  const rest = which === 'rest';
  const token = rest ? 'hearth' : 'shelf';
  const cats = state.cattery.cats.map((cat,index) => act('pet', `<img${index === 0 ? ' id="scene-cat"' : ''} src="${catImage(cat,catPose(cat))}" alt="">`,
    cat.id, `room-cat cat-stage-${catStage(cat)}`, `aria-label="摸摸${catName(cat,index)}"`)).join('');
  return `<section class="room-frame ${rest ? 'rest-frame' : ''}">
      <div class="art-stage"><img src="assets/${which}.png" alt=""></div>
      ${rest ? `<div class="ember${fireOn ? '' : ' out'}" aria-hidden="true"></div>` : `<div class="desk-lamp" data-lit="${deskLampLit()}" aria-hidden="true"></div>`}
      <div class="room-copy">
        <h1>${rest ? '壁炉休息屋' : '清醒自习小屋'}</h1>
        <p>${rest ? '坐一会儿。火光和大猫都在。' : '把手边的一件事慢慢做完。'}</p>
        ${rest ? act('breath', '跟大猫呼吸几下') : act('nav', '安静专注', 'focus')}
      </div>
      ${cats}
      ${act('discover', `<img src="assets/egg-${token}.png" alt="">`, token, 'room-discovery',
        rest ? 'aria-label="看看壁炉" title="看看壁炉"' : 'aria-label="看看书架" title="看看书架"')}
    </section>`;
}

const foodIcon = food => `<img class="cat-food-icon" src="assets/food-${food}.png" alt="">`;
function catDenView() {
  const den = state.cattery;
  const unclaimed = foodToClaim(den);
  const foods = Object.keys(catFoods);
  return `<section class="cat-cupboard" aria-labelledby="cat-food-title">
    <div><h3 id="cat-food-title">食物篮</h3><p class="fine" aria-live="polite">${unclaimed ? `有 ${unclaimed} 份食物可以领。` : `累计专注满 ${focusMinutesPerFood} 分钟，可任选一份食物。`}</p></div>
    <div class="cat-food-shelf">${foods.map(food => `<div class="cat-food-tile">${foodIcon(food)}<span>${catFoods[food]} <strong>${den.food[food]}</strong></span>
      ${act('claim-cat-food',`领${catFoods[food]}`,food,'button',unclaimed ? '' : 'disabled')}</div>`).join('')}</div>
  </section><div class="cat-den-grid">${den.cats.map((cat,index) => {
    const stage = catStage(cat);
    const name = catName(cat,index);
    const growth = stage < catStages.length ? `已喂 ${cat.fed} 份 · 下次长大在 ${catStages[stage]} 份` :
      cat.hasKitten ? '它已经迎来了一只幼猫。' : '再喂一份，就会迎来幼猫。';
    const feed = foods.map(food => act('feed-cat',`喂${catFoods[food]}`,cat.id,'button',
      `data-food="${food}" aria-label="喂${catFoods[food]}给${name}"${den.food[food] && !cat.hasKitten ? '' : ' disabled'}`)).join('');
    return `<article class="cat-den-card cat-stage-${stage}" data-growing="${Boolean(catGestures.get(cat.id)?.growth && catGestures.get(cat.id).until > Date.now())}"><div class="cat-den-cat">
      <img src="${catImage(cat,catPose(cat))}" alt="${catCoats[cat.coat]}"></div>
      <div><h3>${name}</h3><p class="fine">第 ${stage} / 5 阶段</p></div><p class="fine cat-growth">${growth}</p>
      ${stage < catStages.length ? `<progress class="meter" aria-label="${name}的成长" max="10" value="${cat.fed}"></progress>` : ''}
      <div class="row cat-feeding">${feed}</div></article>`;
  }).join('')}</div>`;
}

function timerView() {
  const isRest = timer.stage === 'rest';
  const label = timer.status === 'running' ? '暂停' : timer.status === 'paused' ? '继续' : '开始';
  return `<div class="timer-card">
    <div class="row">${act('stage', '专注', 'focus', 'chip', `aria-pressed="${!isRest}"`)}${act('stage', '休息', 'rest', 'chip', `aria-pressed="${isRest}"`)}</div>
    <div class="timer-row"><span class="clock" data-time>${formatTime(timer.remaining)}</span><span class="phase" data-phase-text>${timerLabel()}</span></div>
    <progress class="meter" aria-label="本段计时进度" data-meter max="${timer.total}" value="${timer.total - timer.remaining}"></progress>
    <div class="row">${act('start-timer', label, '', 'button primary', 'data-timer-button')}${act('reset-timer', '重置')}${act('timer-settings', '时长')}</div>
  </div>`;
}

function audioView() {
  const group = (title, channel, id) => `<div class="sound-group" role="group" aria-label="${title}">
    <div class="between sound-level"><label class="fine" for="${id}">${title}音量 <span data-volume-for="${channel}" aria-hidden="true">${volumeForRoom(channel)}%</span></label>
      <input id="${id}" type="range" min="0" max="100" value="${volumeForRoom(channel)}" data-change="volume" data-channel="${channel}"></div>
    <div class="row">${roomTracks[room][channel].map(([key, label]) => act('noise', label, key, 'chip', `aria-pressed="${ambience.selected(key)}"`)).join('')}</div>
  </div>`;
  const builtIn = soundscapeDefaults[room];
  const latest = savedSoundscapes().at(-1);
  return `${group('环境声','ambient','room-volume')}${group('纯音乐','music','room-music-volume')}
    <div class="radio-presets row">${act('apply-mix',builtIn.name,builtIn.id)}${latest ? act('apply-mix',esc(latest.name),latest.id) : ''}
    ${act('save-mix','保存搭配')}${latest ? act('show-mixes','我的搭配') : ''}</div>
    <div class="between sound-footer"><span class="fine" data-sound-status role="status">${ambience.description()}</span><div class="row">
    ${ambience.ambient.kind || ambience.music.kind ? act('stop-mix','停止声音','','plain') : ''}${act('sound-test','试音','','plain')}</div></div>`;
}

function puzzleView() {
  const {scene, tiles, selected, preview} = puzzle;
  const solved = tiles.every((piece,i) => piece === i);
  const description = solved ? '拼好啦。要再拼一张，还是在这儿坐一会儿？' : selected === null ? '先选一块，再选另一块交换。' : '再选一块，就能交换位置。';
  return `<div class="row puzzle-controls">${[['rest','炉边暖光'],['study','窗边绿意']].map(([key,name]) =>
    act('puzzle-scene',name,key,'chip',`aria-pressed="${scene === key}"`)).join('')}
    ${act('puzzle-preview',preview ? '收起原图' : '看原图','','button',`aria-pressed="${preview}"`)}</div>
    <div class="puzzle-board" data-scene="${scene}" role="group" aria-label="九宫格拼图">
      ${tiles.map((piece,i) => act('puzzle-tile','',i,'puzzle-tile',`data-piece="${piece}" aria-label="第 ${i + 1} 格" aria-pressed="${selected === i}"${solved ? ' disabled' : ''}`)).join('')}
    </div>
    <img class="puzzle-preview"${preview ? '' : ' hidden'} src="assets/${scene}.png" alt="完整拼图">
    <div class="between puzzle-footer"><p class="fine" role="status">${description}</p>${act('puzzle-restart','重拼这一张')}</div>`;
}

function tasksView() {
  const tasks = state.tasks.filter(task => task.day === selectedDay);
  let items = tasks.map(task => `<li class="line-item ${task.done ? 'done' : ''}" draggable="true" data-task="${esc(task.id)}">
    <input type="checkbox" aria-label="完成 ${esc(task.title)}" data-change="task-done" data-value="${esc(task.id)}"${checked(task.done)}>
    <div><strong>${esc(task.title)}</strong><div class="fine">${tag(task.subject)} ${task.time ? esc(task.time) + '　' : ''}${task.minutes ? esc(task.minutes) + ' 分钟' : ''}</div></div>
    ${act('task', '•••', task.id, 'plain square', 'aria-label="编辑、顺延或排序" title="编辑、顺延或排序"')}</li>`).join('');
  const content = items ? `<ul class="task-list">${items}</ul>` : empty('这天还是空白的。想记一件小事，就添进来。');
  return `<section class="panel">
    <div class="between"><h2>${selectedDay === today() ? '今日任务' : '任务日历'}</h2>${act('task', '＋ 添加任务', '', 'button primary')}</div>
    <div class="row">${act('day', '‹', -1, 'plain square', 'aria-label="前一天"')}<input class="date" type="date" aria-label="查看日期" data-change="day" value="${esc(selectedDay)}">${act('day', '›', 1, 'plain square', 'aria-label="后一天"')}${selectedDay !== today() ? act('day', '今天', 0) : ''}</div>
    ${content}</section>`;
}

function scheduleToday() {
  const plan = activePlan();
  const schedule = plan ? scheduleForDay(plan, today()) : [];
  return panel('今日作息', (schedule.length ? `<div class="scroll-list">${schedule.map(item => `<div class="line-item"><strong>${esc(item.start)}${item.end ? '–' + esc(item.end) : ''}</strong>　${esc(item.title)}${item.alert ? tag('提醒') : ''}</div>`).join('')}</div>` :
    empty(plan ? '今天没有安排作息。' : '从一张空白的作息表开始。')) + `<div class="row spaced">${act('nav', '查看作息', 'plans')}</div>`);
}

function studyView() {
  const currentMood = state.moods[today()];
  const date = getDate(today());
  const days = gapDays(today(), state.settings.exam);
  const count = Number.isFinite(days) ? (days > 0 ? `距高考 ${days} 天` : days === 0 ? '高考日' : '高考日期已过') : '设置高考日期';
  const moodBlock = panel('今天感觉怎么样？', `<div class="row">${moods.map(mood => act('mood', mood, mood, 'chip', `aria-pressed="${currentMood === mood}"`)).join('')}</div>
    ${['疲惫', '烦躁'].includes(currentMood) ? `<p class="fine">想换个地方坐坐，可以去壁炉旁。</p>${act('nav', '去休息屋', 'rest')}` : ''}`);
  return `<div class="topline"><p class="date">${esc(date.toLocaleDateString('zh-CN', { dateStyle: 'full' }))}</p>${act('nav', esc(count), 'settings', 'plain stamp', 'title="高考日期设置"')}</div>
    ${roomFrame('study')}
    <div class="layout"><div class="stack">${tasksView()}${scheduleToday()}${state.settings.material && materialOfDay() ? panel('今天的作文素材', materialSummary(materialOfDay()) + `<div class="row spaced">${act('cn-tab', '打开素材本', 'materials')}${act('replace-material', '换一张')}</div>`) : ''}</div>
    <div class="stack">${panel('番茄钟', timerView())}${panel('小收音机', audioView())}${moodBlock}${panel('学习积累', `<div class="row">${act('nav', '翻单词本', 'english')}${act('nav', '读古诗文', 'chinese')}</div>`)}</div></div>`;
}

function restView() {
  const mood = state.moods[today()];
  return `${roomFrame('rest')}
    <div class="layout"><div class="stack">
      ${['疲惫', '烦躁'].includes(mood) ? panel('先给自己一点空闲', '<p>可以听雨、呼吸几下，或者只是坐着。</p>') : ''}
      ${panel('炉边拼图', `<div class="puzzle-entry"><img src="assets/rest.png" alt=""><div><p class="fine">拼一张小屋。累了，随时可以放下。</p>${act('puzzle','打开拼图','','button primary')}</div></div>`)}
      ${panel('呼吸放松', `<div class="breath" id="breath-circle"><span id="breath-label">${breathing ? '准备' : '慢一点'}</span></div>${act('breath', breathing ? '结束呼吸引导' : '开始呼吸引导', '', 'button', 'data-breath-button')}`)}
      ${panel('情绪日记', `<p class="fine">一句也可以，想写的时候再写。</p><div class="row">${act('diary-entry', '记一句', '', 'button primary')}${act('nav', '回看日记', 'diary')}</div>`)}
      ${panel('大猫的猫窝', `<div class="cat-den-entry"><img alt="" src="${catImage(state.cattery.cats[0],catPose(state.cattery.cats[0]))}"><div><p class="fine">领一份食物，看看小猫长大了多少。</p><div class="row">${act('cat-den','打开猫窝','','button primary')}${act('nav','看装扮','eggs')}</div></div></div>`)}
    </div><div class="stack">${panel('番茄钟', timerView())}${panel('小收音机', audioView())}</div></div>`;
}

const planDays = ['周日','周一','周二','周三','周四','周五','周六'];
function plansView() {
  const plan = activePlan();
  const details = plan && `<section class="panel"><div class="between"><h2>${esc(plan.name)}</h2><div class="row">${act('plan', '改名', plan.id)}${act('schedule', '＋ 作息条目', '', 'button primary')}${act('delete-plan', '删除', plan.id)}</div></div>
    ${entries(plan.items).length ? '<p class="fine">拖动条目可以互换时间。</p>' + [...plan.items].sort((a,b) => a.start.localeCompare(b.start)).map(item => `<div class="between line-item" data-schedule="${esc(item.id)}" draggable="true"><div><strong>${esc(item.start)}${item.end ? '–' + esc(item.end) : ''}　${esc(item.title)}</strong><p class="fine">${item.days?.length ? item.days.map(i => planDays[i]).join('、') : '每天'}${item.alert ? '　·　提醒' : ''}</p></div>${act('schedule','编辑',item.id)}</div>`).join('') : empty('为这个方案添加你自己的时间和事项。')}</section>`;
  return heading('作息计划', '从空白开始，随时修改。', act('plan', '＋ 新建方案', '', 'button primary')) +
    (plan ? tabs('select-plan', state.schedule.map(p => [p.id, esc(p.name)]), plan.id) + details : panel('我的作息', empty('比方说，先加上一个你想记住的时间。')));
}

function wordScreen() {
  const word = queue.words[queue.index];
  const finished = queue.mode && !word;
  const card = word ? `<section class="panel book">
      <div class="between"><span class="fine">${queue.mode === 'new' ? '认识新词' : '复习词卡'}</span><span class="fine">${queue.index + 1} / ${queue.words.length}</span></div>
      <p class="paper-title" lang="en">${esc(word.word)}</p>
      ${word.ipa ? `<p class="muted">${esc(word.ipa)}</p>` : ''}
      ${queue.reveal ? `<p class="book-page">${esc(word.meaning)}</p>${word.sense ? `<p>熟词生义　${esc(word.sense)}</p>` : ''}${word.example ? `<p lang="en">${esc(word.example)}</p><small class="fine"${word.source === '原创例句' ? ' lang="zh-CN"' : ''}>${esc(word.source || '例句')}</small>` : ''}
        <div class="row spaced">${['认识', '模糊', '不会'].map(g => act('grade', g, g)).join('')}${act('skip-word', '跳过')}</div>` :
        `<div class="row">${act('reveal', '翻看释义', '', 'button primary')}${act('skip-word', '跳过')}</div>`}
      </section>` : panel('翻一本单词本', empty(finished ? '这一叠翻完了。可以先把书合上。' : '可以学几张新词，也可以翻看以前见过的词。'), 'book');
  const learned = Object.keys(state.words).length;
  const todayStats = state.learned[today()] || { new: [], review: [] };
  return `<div class="layout"><div class="stack">${card}${panel('随手查词', `<label>查找词卡<input id="word-query" data-live="word" placeholder="输入英文或中文释义" value="${esc(query.word)}"></label><p class="fine">查词覆盖高考和大学英语四、六级。每日词卡按高考范围出卡。</p><div class="scroll-list" id="word-results">${wordResults()}</div>`)}</div>
  <div class="stack">${panel('今天想怎么翻？', `<div class="row">${act('word-start', '学一点新词', 'new', 'button primary')}${act('word-start', '翻看旧词', 'review')}</div>`)}
  ${panel('我的单词本', `<p>今天认识新词　${(todayStats.new || []).length}</p><p>今天复习　${(todayStats.review || []).length}</p><p>累计翻过　${learned} 张</p>`)}</div></div>`;
}
function wordResults() {
  const text = query.word.trim().toLowerCase();
  if (!text) return '';
  const ranking = word => {
    const terms = [word.word, ...(word.aliases || [])].map(term => term.toLowerCase());
    if (terms.includes(text)) return 0;
    if (terms.some(term => term.startsWith(text))) return 1;
    if (terms.some(term => term.includes(text))) return 2;
    if (word.meaning.toLowerCase().includes(text)) return 3;
    return 4;
  };
  const matches = library.words.map(word => [word,ranking(word)]).filter(([,rank]) => rank < 4).sort((a,b) => a[1] - b[1]).slice(0,30);
  return matches.length ? matches.map(([word]) => `<div class="between line-item"><div><strong lang="en">${esc(word.word)}</strong> ${tag(word.level)}<p class="fine">${esc(word.meaning)}</p></div>${act('word-detail','翻开',word.word)}</div>`).join('') : empty('还没找到这个词。');
}

const englishNoteTypes = ['阅读','完形','七选五','语法填空','好句','高级句式','衔接词','作文片段'];
function englishView() {
  return heading('英语单词本') + tabs('en-tab', [['words','单词本'],['notes','题型与摘抄']], englishTab) +
    (englishTab === 'words' ? wordScreen() : `<section class="panel"><div class="between"><h2>题型与摘抄</h2>${act('english-note','＋ 记一条','','button primary')}</div>
    <div class="option"><label class="inline"><input type="checkbox" data-change="setting" data-value="weeklyPrompt"${checked(state.settings.weeklyPrompt)}>每周作文片段提醒</label></div>
    <div class="row spaced">${['全部',...englishNoteTypes].map(type => act('filter-note', type, type, 'chip', `aria-pressed="${type === noteFilter}"`)).join('')}</div>
    <div class="spaced">${recordList(state.notes.filter(note => noteFilter === '全部' || note.type === noteFilter), 'english-note', '可以记一句、一个用法，或者一条想弄懂的错因。')}</div></section>`);
}

function recordList(records, editAction, tip) {
  return records.length ? [...records].sort((a,b) => String(b.created || b.day).localeCompare(String(a.created || a.day))).map(record =>
    `<div class="line-item between"><div><strong>${esc(record.title || record.body || record.memo)}</strong>
    <p class="fine">${esc(record.day)}　${esc(record.type || record.subject || '')}${record.minutes ? '　' + esc(record.minutes) + ' 分钟' : ''}${record.count ? '　' + esc(record.count) + ' 题' : ''}</p>
    ${record.title && record.body ? `<p>${esc(record.body)}</p>` : ''}</div>${act(editAction,'查看／编辑',record.id)}</div>`).join('') : empty(tip);
}

function poemList() {
  const needle = query.poem.trim();
  const results = library.poems.filter(poem => (!needle || (poem.title + poem.author).includes(needle)) && (!poemDue || (state.poems[poem.id]?.due && state.poems[poem.id].due <= today())));
  return results.length ? results.map(poem => `<div class="line-item between">${act('open-poem',esc(poem.title),poem.id,'plain text-left square')} ${tag(state.poems[poem.id]?.grade || '未背')}</div>`).join('') : empty('这里暂时没有要看的篇目。');
}

function poemScreen() {
  const poem = library.poems.find(p => p.id === currentPoem);
  const progress = poem ? state.poems[poem.id] || {} : {};
  const lines = poem ? poem.text.split('\n').map(l => l.trim()).filter(Boolean) : [];
  const lineContent = (line, idx) => poemEdit === 'char' ? `<div>${Array.from(line).map((char, j) => act('mark-char',esc(char),`${idx}:${j}`,'plain poem-char' + (progress.chars?.includes(`${idx}:${j}`) ? ' marked' : ''),`aria-pressed="${!!progress.chars?.includes(`${idx}:${j}`)}" aria-label="标记第 ${idx+1} 行第 ${j+1} 字 ${esc(char)}"`)).join('')}</div>`
    : poemEdit === 'line' ?
      act('mark-line',esc(line),idx,'plain poem-line' + (progress.lines?.includes(idx) ? ' marked' : ''),`aria-pressed="${!!progress.lines?.includes(idx)}"`) :
      `<p class="poem-line${progress.lines?.includes(idx) ? ' marked' : ''}">${Array.from(line).map((char, j) => progress.chars?.includes(`${idx}:${j}`) ? `<span class="poem-char marked">${esc(char)}</span>` : esc(char)).join('')}</p>`;
  return `<div class="split">
    ${panel('篇目目录', `<label>查找篇目<input id="poem-query" data-live="poem" value="${esc(query.poem)}" placeholder="篇名或作者"></label>
    <p><label class="inline"><input type="checkbox" data-change="poem-due"${checked(poemDue)}>只看可复习的篇目</label></p><div class="scroll-list" id="poem-results">${poemList()}</div>`)}
    ${poem ? `<section class="panel book"><div class="between"><div><h2>${esc(poem.title)}</h2><p class="fine">${esc(poem.author)}　${esc(poem.scope || '课标背诵篇目')}</p></div></div>
    <div class="row">${poemStates.map(g => act('poem-grade',g,g,'chip',`aria-pressed="${g === (progress.grade || '未背')}"`)).join('')}</div>
    <div class="row spaced">${act('hide-poem',poemHidden ? '显示正文' : '盖住正文')}${act('poem-edit',poemEdit === 'line' ? '完成标记' : '标记易错句','line')}${act('poem-edit',poemEdit === 'char' ? '完成标记' : '标记易错字','char')}</div>
    <div class="book-page spaced">${poemHidden ? '<p class="muted">正文已盖住。</p>' : lines.map(lineContent).join('')}</div>
    </section>` : panel('背诵卷轴', empty('从目录挑一篇。'))}
    </div>`;
}

function materialSource(card) {
  const source = String(card.source || '');
  if (!source) return '';
  const url = source.match(/https:\/\/[^\s]+$/)?.[0];
  const label = url ? source.slice(0, -url.length).replace(/[，、\s]+$/, '') : source;
  return `<div class="fine material-source">出处　${esc(label)} ${url && !card.own ? act('source','查看原文',url,'plain','title="在系统浏览器打开出处"') : url ? esc(url) : ''}</div>`;
}
function materialSummary(card, expanded = false) {
  const notes = card.detail;
  return `<article class="material-card${expanded ? ' material-expanded' : ' material-preview'}">
    <div>${notes ? tag('精读') : ''}${(card.tags || []).map(tag).join('')}</div>
    ${expanded ? '' : `<h3>${esc(card.title || '自记素材')}</h3>`}
    <p>${esc(expanded && notes ? notes.story : card.body)}</p>
    ${expanded ? `${notes ? `<section class="material-section"><h3>落笔角度</h3><p>${esc(notes.angle)}</p></section>
      <section class="material-section material-model"><h3>示范段</h3><p>${esc(notes.sample)}</p></section>
      <section class="material-section"><h3>试写一小段</h3><p>${esc(notes.exercise)}</p></section>` :
      card.tip ? `<section class="material-section"><h3>写作提示</h3><p>${esc(card.tip)}</p></section>` : ''}
      ${materialSource(card)}` : ''}
  </article>`;
}
function materialActions(card) {
  return act('favorite',state.favorites.includes(card.id) ? '取消收藏' : '收藏',card.id) +
    (card.own ? act('own-material','编辑',card.id) : act('material-open',card.detail ? '展开精读' : '查看素材',card.id));
}
function materialResults() {
  const needle = query.material.toLowerCase().trim();
  const results = [...state.ownMaterials, ...library.materials].filter(card => {
    const filterOk = materialFilter === '全部' || (materialFilter === '收藏' && state.favorites.includes(card.id)) ||
      (materialFilter === '我的' && card.own) || (materialFilter === '精读' && card.detail) || card.tags?.includes(materialFilter);
    return filterOk && (!needle || [card.title, card.body, card.tip, card.source, ...Object.values(card.detail || {}), ...(card.tags || [])].join(' ').toLowerCase().includes(needle));
  });
  if (!needle && materialFilter === '全部') results.sort((a,b) => Number(!!b.detail) - Number(!!a.detail));
  const visible = results.slice(0, materialLimit);
  return `<div class="material-shelf">${visible.map(card =>
    `<div class="panel">${materialSummary(card)}<div class="row spaced">${materialActions(card)}</div></div>`).join('')}</div>
    ${!results.length ? empty('这个格子还空着。') : ''}${visible.length < results.length ? `<div class="row spaced">${act('more-materials','继续翻阅')}</div>` : ''}`;
}
function materialScreen() {
  const card = materialOfDay();
  const themes = [...new Set(library.materials.flatMap(card => card.tags))];
  return `${state.settings.material && card ? panel('今日精读 · ' + esc(card.title),
    materialSummary(card, true) + `<div class="row spaced">${act('favorite',state.favorites.includes(card.id) ? '取消收藏' : '收藏',card.id)}${act('replace-material', '换一篇')}${act('toggle-material','关闭每日推荐')}</div>`, 'material-feature') : ''}
    <div class="between spaced"><h2>素材书架</h2>${act('own-material','＋ 记一条','','button primary')}</div>
    <div class="row spaced"><label class="field-grow">查找素材<input data-live="material" value="${esc(query.material)}" placeholder="标题、主题或正文"></label>
    ${choices('书架格子','material-filter',['全部','精读','收藏','我的',...themes],materialFilter,'data-change="material-filter"')}</div>
    <div class="spaced" id="material-results">${materialResults()}</div>`;
}
function chineseView() {
  return heading('语文积累') + tabs('cn-tab', [['poems','古诗文'],['materials','作文素材']], chineseTab) +
    (chineseTab === 'materials' ? materialScreen() : poemScreen());
}

function eggsView() {
  const collections = badges.filter(([key]) => eggFilter === '全部' || eggGroups[eggFilter].includes(key));
  return heading('彩蛋图鉴', '有些小惊喜，会在平常的日子里遇见。') +
    tabs('egg-filter', ['全部', ...Object.keys(eggGroups)].map(name => [name, name]), eggFilter) +
    `<div class="grid">${collections.map(([key,title,short,clue,sprite]) => {
    const unlocked = state.unlocks[key];
    return panel(esc(title), `<img class="stamp-cat ${unlocked ? '' : 'locked'}" src="assets/${eggImage(key, sprite)}.png" alt=""><p>${esc(unlocked ? short : clue)}</p>${unlocked ? act('egg', '翻开图鉴', key) : ''}`);
  }).join('')}</div>`;
}
function settingsView() {
  const settings = state.settings;
  const controls = (title, key, type, attr = '') => `<div class="option"><label for="s-${key}">${title}</label><input id="s-${key}" type="${type}" data-change="setting" data-value="${key}" ${type === 'checkbox' ? checked(settings[key]) : `value="${esc(settings[key])}"`} ${attr}></div>`;
  return heading('设置') + `<div class="layout"><div class="stack">
    ${panel('时间与学习', controls('高考日期', 'exam','date') + controls('专注时长（分钟）','focus','number','min="1" max="180"') + controls('休息时长（分钟）','rest','number','min="1" max="120"') + controls('每日新词上限','newWords','number','min="0" max="150"') + controls('每日复习上限','reviews','number','min="0" max="250"') + controls('每日作文素材','material','checkbox'))}
    ${panel('本机记录', `<p class="fine">计划、复习、日记、收藏和自记素材随 Windows 账户保留。</p><div class="row">${act('backup','导出备份')}${act('restore','从备份恢复')}</div>`)}
    </div><div class="stack">
    ${panel('桌面大猫', controls('显示桌面大猫','pet','checkbox') + controls('大猫大小','petScale','range','min="50" max="175"') + controls('大猫透明度','petOpacity','range','min="25" max="100"') + controls('摸大猫时的声音','catSound','checkbox') + controls('计时时悬浮显示','overlay','checkbox') + '<p class="fine">Ctrl + Alt + M　显示或隐藏大猫</p>')}
    ${panel('资料与许可','<p class="fine">本机资料可在安装目录的 app\\data 查阅。内置古诗文与英文词表保留原数据许可。作文卡包含原创写法和可核验出处。</p>')}
    </div></div>`;
}
