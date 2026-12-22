import { recordCategory } from './classification.js';

export const isHeartDay = note => note?.tone === 'love' && !!note.heart;

const categories = {research:'research', delivery:'project', software:'software', longterm:'longterm', personal:'life', misc:'misc', mood:'mood'};
export const dayReason = {research:'科研', project:'项目', software:'软件', longterm:'长期推进', life:'生活', misc:'杂事', mood:'心情', love:'恋爱', gray:'失控', unclassified:'番茄未设置类型', unknown:'暂无主导类型'};

const activityNames = {班:'值班', 游:'出游', 赛:'比赛', 项:'项目', 备:'备赛'};
export const activityName = note => note && (activityNames[note.mark] || (note.mark === '爱' ? '恋爱' : note.mark));

// Only neighbouring days within the displayed week can spell a two-character activity.
export function weekActivityMarks(days) {
  const same = (a,b) => b && !b.future && !b.note?.cellLabel && a.note.mark === b.note?.mark &&
    a.note.tone === b.note.tone && !!a.note.heart === !!b.note.heart;
  const marks = days.map(() => '');
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (day.future || !day.note) continue;
    if (day.note.heart) {
      if (day.note.mark === '游' && day.note.cellLabel) marks[i] = day.note.cellLabel;
      continue;
    }
    if (day.count > 3) continue;
    if (day.note.cellLabel) {
      marks[i] = day.note.cellLabel;
      continue;
    }
    if (['爱','失'].includes(day.note.mark)) continue;
    const next = days[i+1];
    const word = activityNames[day.note.mark];
    if (word && same(day,next) && next.count <= 3) {
      marks[i] = word[0];
      marks[++i] = word[1];
    } else if (!day.count || same(day,next) || same(day,days[i-1])) {
      marks[i] = day.note.mark;
    }
  }
  return marks;
}

const ramps = {
  research:['#f0f1f4','#fde3e1','#f9bcb8','#f38b82','#e5533f','#c22f1f'],
  project:['#fff9de','#fff3b9','#ffed9b','#ffe57a','#ffdb5e','#ffd346','#ffcc38','#ffc32c'],
  apricot:['#fff1e6','#ffe6d2','#ffdac0','#fbcbaa','#f6ba94','#efa77e']
};
const researchLimits = [0,1,3,5,8];
const projectLimits = [0,2,5,8,12,15,18];
const otherLimits = [1,3,5,8,14];
const tier = (count,limits) => limits.filter(limit => count > limit).length;
const redInk = ['#33383a','#b32b1b','#b32b1b','#7a1f14','#fff','#fff'];

function paint(tone,count,met) {
  const limits = tone === 'research' ? researchLimits : tone === 'project' ? projectLimits : otherLimits;
  const hex = ramps[tone][tier(count,limits)];
  if (tone !== 'research' || !met) return hex;
  // Retain the original 22% weekly-goal gold overlay on research.
  return '#' + [232,169,23].map((gold,i) => Math.round(
    parseInt(hex.slice(1+i*2,3+i*2),16)*0.78 + gold*0.22
  ).toString(16).padStart(2,'0')).join('');
}

function proportionalFill(parts,count,met) {
  const total = parts.reduce((sum,[,n]) => sum+n,0);
  const widths = parts.map(([,n]) => 100*n/total);
  // A transition is centred on the actual boundary. Limit both sides so
  // even a small middle category retains a band of its own colour.
  const halves = widths.slice(0,-1).map((width,i) =>
    0.78*Math.min(width/(i ? 2 : 1),widths[i+1]/(i+2 === widths.length ? 1 : 2)));
  let end = 0;
  const stops = parts.flatMap(([key],i) => {
    const start = end;
    end += widths[i];
    const color = paint(key,count,met);
    return [color+' '+(start+(halves[i-1] || 0)).toFixed(2)+'%',
            color+' '+(end-(halves[i] || 0)).toFixed(2)+'%'];
  });
  return 'linear-gradient(to bottom,'+stops.join(',')+')';
}

function calendarHue(category) {
  return category === 'research' || category === 'project' ? category : 'apricot';
}

export function calendarDay(count,records,note,past,tracked,previous='',met=false) {
  const raw = new Map();
  for (const record of records) {
    if (!Number.isSafeInteger(record.completedCount) || record.completedCount <= 0) continue;
    const category = categories[recordCategory(record)] || 'misc';
    raw.set(category,(raw.get(category) || 0)+record.completedCount);
  }
  const heart = isHeartDay(note);
  const accent = note?.tone;
  const amounts = new Map();
  for (const [category,n] of raw) {
    const assigned = raw.size === 1 && ['project','research'].includes(accent) ? accent : category;
    const hue = calendarHue(assigned);
    amounts.set(hue,(amounts.get(hue) || 0)+n);
  }
  if (!amounts.size) amounts.set(calendarHue(accent),1);
  const parts = [...amounts].sort(([a,an],[b,bn]) =>
    Number(b === previous)-Number(a === previous) || bn-an);
  const tone = parts.length > 1 ? 'mixed' : parts[0][0];
  let background = '#eff0f3';
  if (raw.size || (note && !heart)) {
    background = parts.length === 1 ? paint(tone,count,met) : proportionalFill(parts,count,met);
  }
  const color = heart ? (count<=1 ? '#973455' : count<=3 ? '#8e284e' : '#742141') :
    tone === 'research' ? redInk[tier(count,researchLimits)] :
    count > 5 ? '#fff' : tone === 'project' ? '#836000' : '#33383a';
  const text = count || note || (past && tracked) ? String(Math.round(count)) : '';
  const breakdown = [...raw].map(([key,n]) => dayReason[key]+' '+n+' 个').join(' · ');
  return {tone,heart,text,background,color,breakdown,
    lastTone:!heart && (raw.size || note) ? parts[parts.length-1][0] : ''};
}
