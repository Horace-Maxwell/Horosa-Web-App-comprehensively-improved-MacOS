/**
 * 八字左栏两个取法开关:禄刃定格(luRenGe:按禄刃位 luren 缺省 / 按月令本气比劫 benqi)、
 * 卦释配卦(guaScheme:天干按纳甲 najia 缺省 / 天干按方位 fangwei)—— 引擎、页面参数、重排、快照、AI 挂载、存储值域、计算服务同表。
 */
import fs from 'fs';
import moment from 'moment';
import astroModel from '../../models/astro';
import path from 'path';
import BaZi, { buildBaziSnapshotForParams } from '../../components/cntradition/BaZi';
import { buildChartBaziParams } from '../aiAnalysisContext/chartParams';
import { buildLocalBaziResult, fangweiGanGuaName, resolveGuaScheme, BAZI_GANZHI_GUA_NAMES } from '../baziLunarLocal';
import { BAZI_OPT_DOMAINS, baziOptFromRecord } from '../baziStoredOpt';
import { TECHNIQUE_SETTINGS_SCHEMA } from '../techniqueMountSettings/schema';

const BASE = { zone: '+08:00', lon: '113e00', lat: '23n00', gpsLon: 113.0, gpsLat: 23.0, gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, phaseType: 0, godKeyPos: '年' };
const at = (date, time, extra)=>buildLocalBaziResult({ ...BASE, date, time, ...(extra || {}) }).bazi;

// 在给定年里逐日找一个满足条件的盘(引擎说了算,不靠手算干支)
function findDay(year, months, pred){
	for(const m of months){
		for(let d = 1; d <= 28; d += 1){
			const date = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
			const bz = at(date, '12:00:00');
			if(pred(bz.fourColumns)){ return date; }
		}
	}
	return null;
}

describe('卦释配卦:天干按方位的表', ()=>{
	test('甲乙震 丙丁离 庚辛兑 壬癸坎;戊己寄四维:寅至未戊巽己坤,申至丑戊乾己艮', ()=>{
		expect(['甲', '乙', '丙', '丁', '庚', '辛', '壬', '癸'].map((g)=>fangweiGanGuaName(g))).toEqual(['震', '震', '离', '离', '兑', '兑', '坎', '坎']);
		['寅', '卯', '辰', '巳', '午', '未'].forEach((z)=>{
			expect([fangweiGanGuaName('戊', z), fangweiGanGuaName('己', z)]).toEqual(['巽', '坤']);
		});
		['申', '酉', '戌', '亥', '子', '丑'].forEach((z)=>{
			expect([fangweiGanGuaName('戊', z), fangweiGanGuaName('己', z)]).toEqual(['乾', '艮']);
		});
		expect(resolveGuaScheme('fangwei')).toBe('fangwei');
		[undefined, '', 'najia', 'x'].forEach((v)=>expect(resolveGuaScheme(v)).toBe('najia'));
	});
	test('计算服务 gua.json「干支方位」与本地逐项相同(天干 / 戊己带季节地支 / 地支)', ()=>{
		const file = path.resolve(__dirname, '..', '..', '..', '..', 'astrostudysrv', 'astrostudycn', 'src', 'main', 'java', 'spacex', 'astrostudycn', 'helper', 'gua.json');
		const javaMap = JSON.parse(fs.readFileSync(file, 'utf8'))['干支方位'];
		const ZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
		const local = {};
		'甲乙丙丁庚辛壬癸'.split('').forEach((g)=>{ local[g] = fangweiGanGuaName(g); });
		['戊', '己'].forEach((g)=>ZHI.forEach((z)=>{ local[`${g}${z}`] = fangweiGanGuaName(g, z); }));
		ZHI.forEach((z)=>{ local[z] = BAZI_GANZHI_GUA_NAMES[z]; });
		expect(javaMap).toEqual(local);
	});
});

describe('卦释配卦:引擎', ()=>{
	const PILLARS = ['year', 'month', 'day', 'time', 'tai', 'ming', 'shen'];
	test('缺省与 najia 逐字相同;fangwei 只换天干卦与由它起的本卦 / 互卦 / 旁通,地支卦不动', ()=>{
		const d0 = at('1990-05-20', '10:00:00');
		const dn = at('1990-05-20', '10:00:00', { guaScheme: 'najia' });
		const df = at('1990-05-20', '10:00:00', { guaScheme: 'fangwei' });
		expect(JSON.stringify(dn.fourColumns)).toBe(JSON.stringify(d0.fourColumns));
		const monZhi = df.fourColumns.month.branch.cell;
		PILLARS.forEach((k)=>{
			const p = df.fourColumns[k];
			const z = k === 'tai' ? p.branch.cell : monZhi;
			const want = fangweiGanGuaName(p.stem.cell, z);
			expect([k, p.stem.gua.name]).toEqual([k, want]);
			expect([k, p.huGuaUp.name]).toEqual([k, want]);
			expect(p.branch.gua.name).toBe(d0.fourColumns[k].branch.gua.name);
			// 本卦 = 下卦(支)三爻 + 上卦(干)三爻
			expect(p.gua64.yao.slice(0, 3)).toEqual(d0.fourColumns[k].gua64.yao.slice(0, 3));
			expect(p.gua64.yao.slice(3)).toEqual(p.stem.gua.yao);
			// 旁通 = 全爻反转;互卦 = 爻 234 / 345
			expect(p.tongGua.yao).toEqual(p.gua64.yao.map((y)=>1 - y));
			expect(p.huGua.yao).toEqual([...p.gua64.yao.slice(1, 4), ...p.gua64.yao.slice(2, 5)]);
		});
		// 藏干的卦不动
		expect(JSON.stringify(df.fourColumns.month.stemInBranch)).toBe(JSON.stringify(d0.fourColumns.month.stemInBranch));
	});
	test('戊日:春夏月配巽、秋冬月配乾(月令定季);两法确有不同', ()=>{
		const spring = findDay(1990, [4, 5], (c)=>c.day.stem.cell === '戊' && '寅卯辰巳午未'.indexOf(c.month.branch.cell) >= 0);
		const autumn = findDay(1990, [9, 10], (c)=>c.day.stem.cell === '戊' && '申酉戌亥子丑'.indexOf(c.month.branch.cell) >= 0);
		expect(spring).not.toBeNull();
		expect(autumn).not.toBeNull();
		expect(at(spring, '12:00:00', { guaScheme: 'fangwei' }).fourColumns.day.stem.gua.name).toBe('巽');
		expect(at(autumn, '12:00:00', { guaScheme: 'fangwei' }).fourColumns.day.stem.gua.name).toBe('乾');
		expect(at(spring, '12:00:00').fourColumns.day.stem.gua.name).toBe('坎');   // 纳甲:坎纳戊
	});
	test('胎元的戊己看胎元自己的地支:月柱丁巳(夏)→ 胎元戊申配乾(秋),不随月令配巽', ()=>{
		const date = findDay(1993, [5, 6], (c)=>c.month.ganzi === '丁巳');
		expect(date).not.toBeNull();
		const f = at(date, '12:00:00', { guaScheme: 'fangwei' }).fourColumns;
		expect(f.tai.ganzi).toBe('戊申');
		expect(f.tai.stem.gua.name).toBe('乾');
		expect(f.month.stem.gua.name).toBe('离');
	});
});

describe('禄刃定格 / 卦释配卦:页面参数、重排、快照、挂载、存储', ()=>{
	const fieldsOf = ()=>{
		const f = {}; Object.keys(astroModel.state.fields).forEach((k)=>{ f[k] = { ...astroModel.state.fields[k] }; });
		const dt = moment('1990-05-20 10:00:00', 'YYYY-MM-DD HH:mm:ss'); dt.zone = '+08:00'; dt.ad = 1;
		const mk = ()=>Object.assign(dt.clone(), { zone: '+08:00', ad: 1 });
		f.date = { ...f.date, value: mk() }; f.time = { ...f.time, value: mk() }; f.zone = { ...f.zone, value: '+08:00' };
		return f;
	};
	const callGen = (baziOpt)=>{
		const fields = fieldsOf();
		return BaZi.prototype.genParams.call({ props: { fields }, state: { baziOpt } }, fields);
	};
	test('genParams 发两键;没选 = 缺省档', ()=>{
		const p = callGen({});
		expect([p.luRenGe, p.guaScheme]).toEqual(['luren', 'najia']);
		const q = callGen({ luRenGe: 'benqi', guaScheme: 'fangwei' });
		expect([q.luRenGe, q.guaScheme]).toEqual(['benqi', 'fangwei']);
	});
	test('换档触发重排(进 needRefetch)', ()=>{
		const src = fs.readFileSync(path.join(__dirname, '../../components/cntradition/BaZi.js'), 'utf8');
		expect(src).toMatch(/\(prev\.luRenGe \|\| 'luren'\) !== \(opt\.luRenGe \|\| 'luren'\)/);
		expect(src).toMatch(/\(prev\.guaScheme \|\| 'najia'\) !== \(opt\.guaScheme \|\| 'najia'\)/);
	});
	test('快照:非缺省档各写一行;缺省档逐字不变', async ()=>{
		const date = findDay(1990, [4, 5], (c)=>c.day.stem.cell === '戊');
		const P = { ...BASE, date, time: '12:00:00' };
		const s0 = await buildBaziSnapshotForParams(P);
		const s1 = await buildBaziSnapshotForParams({ ...P, luRenGe: 'luren', guaScheme: 'najia' });
		expect(s1).toBe(s0);
		expect(s0).not.toMatch(/禄刃定格：|配卦：/);
		const s2 = await buildBaziSnapshotForParams({ ...P, luRenGe: 'benqi', guaScheme: 'fangwei' });
		expect(s2).toMatch(/禄刃定格：按月令本气比劫/);
		expect(s2).toMatch(/配卦：天干按方位/);
		expect(s2).toMatch(/日柱 戊\S+:本卦 /);
		expect(s2).not.toBe(s0);
	});
	test('AI 无头重算:记录里的值优先,坏值 / 没有回缺省', ()=>{
		const record = { birth: '1990-05-20 10:00:00', zone: '+08:00', lon: '113e00', lat: '23n00', gpsLon: 113, gpsLat: 23, gender: 1 };
		const a = buildChartBaziParams({ ...record, luRenGe: 'benqi', guaScheme: 'fangwei' });
		expect([a.luRenGe, a.guaScheme]).toEqual(['benqi', 'fangwei']);
		const b = buildChartBaziParams({ ...record, luRenGe: 'xx', guaScheme: 1 });
		expect([b.luRenGe, b.guaScheme]).toEqual(['luren', 'najia']);
		expect(baziOptFromRecord({}, 'guaScheme', 'najia')).toBe('najia');
	});
	test('存储值域与挂载齿轮同表', ()=>{
		expect(BAZI_OPT_DOMAINS.luRenGe).toEqual(['luren', 'benqi']);
		expect(BAZI_OPT_DOMAINS.guaScheme).toEqual(['najia', 'fangwei']);
		const list = TECHNIQUE_SETTINGS_SCHEMA.bazi.fields;
		const byName = (n)=>list.find((f)=>f.name === n);
		expect(byName('luRenGe').options.map((o)=>o.value)).toEqual(BAZI_OPT_DOMAINS.luRenGe);
		expect(byName('guaScheme').options.map((o)=>o.value)).toEqual(BAZI_OPT_DOMAINS.guaScheme);
		expect([byName('luRenGe').default, byName('guaScheme').default]).toEqual(['luren', 'najia']);
	});
});
