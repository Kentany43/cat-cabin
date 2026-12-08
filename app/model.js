'use strict';

const subjects = ['语文', '英语', '数学', '政治', '历史', '地理'];
const moods = ['精力充沛', '平稳', '疲惫', '烦躁'];
const poemStates = ['未背', '能背', '易错句', '已熟'];
const roomTracks = {
  study: { ambient: [['study-rain','隔窗细雨'], ['study-library','安静图书馆'], ['study-pink','低频粉红噪音'], ['birdsong','林间鸟鸣'], ['ocean','海浪声']],
    music: [['soft-piano','窗边钢琴'], ['ambient-keys','晚风电钢琴']] },
  rest: { ambient: [['rain','雨声'], ['library','图书馆'], ['forest','森林'], ['fire','柴火声'], ['birdsong','林间鸟鸣'], ['ocean','海浪声']],
    music: [['soft-piano','窗边钢琴'], ['ambient-keys','晚风电钢琴'], ['music','轻柔和弦']] }
};
const soundscapeDefaults = {
  study: { id:'rainy-study', name:'雨天自习', ambient:'study-rain', music:'soft-piano', ambientVolume:46, musicVolume:25 },
  rest: { id:'night-shore', name:'晚间休息', ambient:'ocean', music:'ambient-keys', ambientVolume:45, musicVolume:26 }
};
const keyOfDay = (date = new Date()) => {
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return parts.map((part, i) => i ? String(part).padStart(2, '0') : part).join('-');
};
const getDate = key => new Date(key + 'T12:00:00');
const shiftDay = (key, days) => {
  const date = getDate(key);
  date.setDate(date.getDate() + days);
  return keyOfDay(date);
};
const gapDays = (from, to) => Math.round((getDate(to) - getDate(from)) / 86400000);
const id = () => crypto.randomUUID();
const limit = (raw, low, high, fallback = low) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(low, Math.min(high, Math.round(n))) : fallback;
};
const values = value => (value && typeof value === 'object' && !Array.isArray(value)) ? value : {};
const entries = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
const catCoats = { black:'黑猫', cream:'奶白猫', orange:'橘猫' };
const catFoods = { banana:'香蕉', milk:'牛奶' };
const catStages = [0,1,3,6,10];
const focusMinutesPerFood = 10;
const focusSecondsPerFood = focusMinutesPerFood * 60;
const whole = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
const catStage = cat => catStages.findLastIndex(threshold => cat.fed >= threshold) + 1;
const catName = (cat,index) => index === 0 ? '大猫' : catCoats[cat.coat] + ' ' + (index + 1);
const foodToClaim = den => Math.max(0, Math.floor(den.focusSeconds / focusSecondsPerFood) - den.claimed);

function makeCattery(raw, logs) {
  const saved = values(raw);
  const cats = [{id:'original-cat', coat:'black', fed:0, hasKitten:false}];
  const seen = new Set();
  for (const cat of entries(saved.cats)) {
    if (typeof cat.id !== 'string' || !cat.id || seen.has(cat.id) || !Object.hasOwn(catCoats,cat.coat)) continue;
    seen.add(cat.id);
    const fed = Math.min(10,whole(cat.fed));
    const entry = {id:cat.id, coat:cat.coat, fed, hasKitten:fed === 10 && cat.hasKitten === true};
    if (cat.id === cats[0].id) cats[0] = {...entry, coat:'black'};
    else cats.push(entry);
  }
  // Earlier versions identified completed focus sessions with this title and subject.
  const focusSeconds = Object.hasOwn(saved,'focusSeconds') ? whole(saved.focusSeconds) : logs.reduce((total,log) =>
    total + (log.subject === '专注' && log.title === '安静专注' ? Math.min(180,whole(log.minutes)) * 60 : 0), 0);
  return { cats, focusSeconds, claimed:Math.min(Math.floor(focusSeconds / focusSecondsPerFood),whole(saved.claimed)),
    food:{banana:whole(saved.food?.banana), milk:whole(saved.food?.milk)} };
}
function claimCatFood(den, food) {
  if (!Object.hasOwn(catFoods,food) || !foodToClaim(den)) return false;
  den.claimed++;
  den.food[food]++;
  return true;
}
function feedCatteryCat(den, catId, food, random = Math.random) {
  const cat = den.cats.find(entry => entry.id === catId);
  if (!cat || cat.hasKitten || !Object.hasOwn(catFoods,food) || !den.food[food]) return null;
  den.food[food]--;
  if (cat.fed === catStages.at(-1)) {
    const coats = Object.keys(catCoats);
    const kitten = {id:id(), coat:coats[Math.floor(random() * coats.length)], fed:0, hasKitten:false};
    cat.hasKitten = true;
    den.cats.push(kitten);
    return {cat,kitten,grew:false};
  }
  const before = catStage(cat);
  cat.fed++;
  return {cat,grew:catStage(cat) > before};
}
const makeState = raw => {
  const state = values(raw);
  const logs = entries(state.logs);
  return {
    ...state,
    version: 1, welcomed: !!state.welcomed,
    settings: {
      exam: '2027-06-07', focus: 25, rest: 5, newWords: 10, reviews: 15,
      material: true, pet: true, petScale: 100, petOpacity: 100, catSound: false,
      studyVolume: 55, restVolume: 50, studyMusicVolume: 34, restMusicVolume: 34, overlay: true, weeklyPrompt: false,
      ...values(state.settings),
      catSound: state.settings?.catClickDefaults === 1 ? state.settings.catSound !== false : true,
      catClickDefaults: 1
    },
    schedule: entries(state.schedule), planId: typeof state.planId === 'string' ? state.planId : '',
    tasks: entries(state.tasks), logs, diary: entries(state.diary), cattery:makeCattery(state.cattery,logs),
    soundPresets: entries(state.soundPresets),
    notes: entries(state.notes), ownMaterials: entries(state.ownMaterials),
    favorites: Array.isArray(state.favorites) ? state.favorites.filter(v => typeof v === 'string') : [],
    moods: values(state.moods), words: values(state.words), poems: values(state.poems),
    learned: values(state.learned), unlocks: values(state.unlocks), outfit: state.outfit || '',
    materialViews: values(state.materialViews), materialOffset: values(state.materialOffset),
    daysWorked: values(state.daysWorked), daysRested: values(state.daysRested)
  };
};

function wordProgress(previous, grade, today) {
  const streak = limit(previous && previous.streak, 0, 3, 0);
  const remembered = grade === '认识';
  const newStreak = remembered ? Math.min(streak + 1, 3) : 0;
  const days = remembered ? [0, 1, 3, 7][newStreak] : grade === '模糊' ? 1 : 0;
  return { grade, streak: newStreak, last: today, due: shiftDay(today, days), count: (previous?.count || 0) + 1 };
}
function poemProgress(grade, today, old = {}) {
  const days = { 未背: 0, 能背: 3, 易错句: 1, 已熟: 7 }[grade];
  return { lines: old.lines || [], chars: old.chars || [], grade, last: today, due: shiftDay(today, days) };
}

class Pomodoro {
  constructor(duration, now = () => Date.now()) {
    this.duration = duration;
    this.now = now;
    this.stage = 'focus';
    this.status = 'ready';
    this.remaining = this.total = this.duration(this.stage) * 60;
    this.deadline = 0;
  }
  choose(stage) {
    this.stage = stage;
    this.status = 'ready';
    this.remaining = this.total = this.duration(stage) * 60;
    this.deadline = 0;
  }
  toggle() {
    if (this.status === 'running') {
      this.tick();
      if (this.status === 'running') this.status = 'paused';
      return;
    }
    if (this.status !== 'paused') this.choose(this.stage);
    this.deadline = this.now() + this.remaining * 1000;
    this.status = 'running';
  }
  tick() {
    if (this.status !== 'running') return false;
    this.remaining = Math.max(0, Math.ceil((this.deadline - this.now()) / 1000));
    if (this.remaining) return false;
    this.status = 'finished';
    return true;
  }
}
