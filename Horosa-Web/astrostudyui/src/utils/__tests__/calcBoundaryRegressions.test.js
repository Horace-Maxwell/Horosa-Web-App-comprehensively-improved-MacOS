// 一组边界口径回归:立春换年(奇门年家 / 择日年柱与年神 / 黄历年神)、乌鲁克图式闰年步进、近轴角跨 0°、
// 29~31 日生人的月限起点、MCP 分段不劈代理对、点号写法的 Claude 型号查窗口与价档。每条在旧代码上都是红的。
import { calcDunJia } from '../../components/dunjia/DunJiaCalc';
import { buildLocalBaziResult } from '../baziLunarLocal';
import { zaoMing } from '../../components/fengshui/zeri';
import { buildHuangliDay } from '../../components/calendar/huangliDay';
import { urukSchemeOf, solsticeEquinoxJd, jdnToBabylonian } from '../../divination/babylon/calendar';
import { computePredominator } from '../astroClassicalDerived';
import { profectionMD } from '../../divination/engine/timeLords';
import { sliceResourceText, truncateForMcp } from '../aiAgent/mcpBridge';
import { contextWindowForModel, estimateUsageCost } from '../aiAnalysisProviders';

const gzOf = (p)=>(p && (p.ganzhi || p.ganZhi)) || '';
function nongli(date, time){
	const local = buildLocalBaziResult({ date, time, zone: '+08:00', lon: '120e00', lat: '0n00', gpsLon: 120, gpsLat: 0, ad: 1, gender: 1, timeAlg: 1, after23NewDay: 0 });
	const f = local.bazi.fourColumns;
	return { ...local.bazi.nongli, bazi: local.bazi, yearGanZi: gzOf(f.year), monthGanZi: gzOf(f.month), dayGanZi: gzOf(f.day), time: gzOf(f.time), timeGanZi: gzOf(f.time) };
}
const fields = (d, t)=>({ date: { value: { format: ()=>d } }, time: { value: { format: ()=>t } }, zone: { value: '+08:00' } });
const yearJia = (d, v)=>{
	const p = calcDunJia(fields(d, '10:00:00'), nongli(d, '10:00:00'), { school: '转盘', qijuMethod: 'zhirun', paiPanType: 0, yearJiaJu: v }, {});
	return `${p.sanYuan}${p.juShu || p.juText}`;
};

describe('立春换年', ()=>{
	test('奇门年家:立春前(1 月)仍按上一年定局', ()=>{
		expect(yearJia('2026-01-20', 'yinian')).toBe(yearJia('2025-06-01', 'yinian'));
		expect(yearJia('2026-03-01', 'yinian')).not.toBe(yearJia('2025-06-01', 'yinian'));
		// 1984-01-20 年柱癸亥,属 1924 起的中元甲子(四局);1984 立春后才入下元(七局)
		expect(yearJia('1984-01-20', 'sanyuan')).toBe(yearJia('1983-08-01', 'sanyuan'));
		expect(yearJia('1984-03-01', 'sanyuan')).not.toBe(yearJia('1983-08-01', 'sanyuan'));
	});
	test('择日造命:年柱与年神都按立春年', ()=>{
		const jan = zaoMing({ zuoShan: '午', y: 2026, m: 1, d: 26 });   // 庚子日;乙巳年岁破在亥,不在子
		expect(jan.pillars[0]).toBe('乙巳');
		expect(jan.items.filter((i)=>/岁破/.test(i.effect))).toEqual([]);
		const feb = zaoMing({ zuoShan: '午', y: 2026, m: 2, d: 10 });   // 立春后、正月初一前:丙午年
		expect(feb.pillars[0]).toBe('丙午');
	});
	test('理气工作台择日卡:年神与同卡造命同一立春年', ()=>{
		const { computeLiqi } = require('../../components/fengshui/liqiWorkspace/compute');
		const r = computeLiqi('zeri', { zr: { zuoShan: '午', year: 2026, m: '1', d: '26' } }, {});
		expect(r.zaoming.pillars[0]).toBe('乙巳');
		expect(r.yg.yearGanZhi).toBe('乙巳');
		const r2 = computeLiqi('zeri', { zr: { zuoShan: '午', year: 2026, m: '2', d: '10' } }, {});
		expect(r2.yg.yearGanZhi).toBe('丙午');
		const blank = computeLiqi('zeri', { zr: { zuoShan: '午', year: 2026, m: '', d: '' } }, {});
		expect(blank.yg.yearGanZhi).toBe('丙午');   // 月日未填:按公历年号
	});
	test('黄历:年神与卡上年柱同一年', ()=>{
		const r = buildHuangliDay(2026, 1, 26);
		expect(r.lunar.yearGZ).toBe('乙巳');
		expect(r.yearGods.yearGanZhi).toBe('乙巳');
	});
});

test('乌鲁克图式夏至:十九年周期内与历上实际夏至同月、相差不过一日(闰年后月号退一)', ()=>{
	for(let se = 77; se <= 95; se++){
		const u = urukSchemeOf(se).summerSolstice;
		const bd = jdnToBabylonian(Math.round(solsticeEquinoxJd(se - 311, 90)));
		const scheme = u.m * 30 + u.t;
		const actual = Math.floor(bd.month.n) * 30 + bd.day;
		expect(`SE${se}:${Math.abs(scheme - actual) <= 1.5}`).toBe(`SE${se}:true`);
	}
});

test('主宰星判「近轴角」:跨 0° 的 7° 与不跨 0° 的 7° 同判', ()=>{
	const mk = (sunLon, ascLon)=>({ chart: { isDiurnal: true,
		objects: [{ id: 'Sun', lon: sunLon, sign: 'Aries', house: 12 }, { id: 'Moon', lon: 200, sign: 'Libra', house: 6 }],
		angles: [{ id: 'Asc', lon: ascLon }, { id: 'MC', lon: (ascLon + 270) % 360 }, { id: 'Desc', lon: (ascLon + 180) % 360 }, { id: 'IC', lon: (ascLon + 90) % 360 }] } });
	expect(computePredominator(mk(2, 355), {}).sunFactors).toContain('近轴角');
	expect(computePredominator(mk(12, 5), {}).sunFactors).toContain('近轴角');
});

test('月限 / 日限:31 日生人从当年生日起算,不截到 28 日', ()=>{
	expect(profectionMD('2000-03-31', '2024-03-31')).toMatchObject({ monthly: 1, daily: 1, monthsSinceBirthday: 0 });
	expect(profectionMD('2000-03-31', '2024-04-29')).toMatchObject({ monthly: 1, monthsSinceBirthday: 0 });
	expect(profectionMD('2000-03-15', '2024-04-15')).toMatchObject({ monthsSinceBirthday: 1 });
	expect(profectionMD('2000-02-29', '2025-03-01')).toMatchObject({ monthsSinceBirthday: 0 });   // 平年:落到 2-28
});

describe('MCP 分段只在码点边界切', ()=>{
	const isLone = (s)=>/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);
	const text = `${'天'.repeat(9)}𠀀地玄黄`;
	test('分段读:每段都不含孤立代理项,拼回原文', ()=>{
		const a = sliceResourceText(text, 0, 10, 'horosa://x');
		expect(isLone(a.text)).toBe(false);
		const b = sliceResourceText(text, a.nextOffset, 10, 'horosa://x');
		expect(isLone(b.text)).toBe(false);
		expect(text.slice(0, a.nextOffset) + text.slice(b.offset, b.offset + (b.nextOffset == null ? text.length : b.nextOffset) - b.offset)).toBe(text);
		expect(isLone(sliceResourceText(text, 10, 10, 'u').text)).toBe(false);   // 客户端给的 offset 落在代理对中间
		expect(sliceResourceText(text, 9, 1, 'u').text.startsWith('𠀀')).toBe(true);   // max=1 碰上代理对:整字给出
	});
	test('整段截断:截点不劈字', ()=>{
		expect(isLone(truncateForMcp(text, 10).text)).toBe(false);
	});
});

test('Claude 型号点号写法(中转站常用)与连字符写法查到同一窗口与价档', ()=>{
	for(const [dot, dash] of [['anthropic/claude-opus-4.6', 'claude-opus-4-6'], ['anthropic/claude-sonnet-4.6', 'claude-sonnet-4-6'], ['claude-3.5-sonnet', 'claude-3-5-sonnet']]){
		expect(contextWindowForModel(dot)).toBe(contextWindowForModel(dash));
		expect(estimateUsageCost(dot, 1000, 1000)).toEqual(estimateUsageCost(dash, 1000, 1000));
	}
	expect(estimateUsageCost('anthropic/claude-opus-4.6', 1000, 1000)).not.toBe(null);
	expect(contextWindowForModel('gpt-4.1')).toBe(contextWindowForModel('gpt-4.1'));
});
