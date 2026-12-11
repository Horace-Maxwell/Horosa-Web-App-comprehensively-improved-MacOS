// 「节气按纬度调整」(记录字段 adjustJieqi;八字左栏「节气」):本地引擎与计算服务同式 ——
// 纬度在 23.5°–66.5° 之间时节气整体平移 北纬 (纬度−35)×2 天 / 南纬 (纬度+35)×2 天,年柱、月柱、起运随之。锁:
//   ① 平移天数的公式与边界(与计算服务 BaZi.jieqiShiftDays 同式);
//   ② 引擎:节气推后 D 天 ≡ 拿「出生 − D」去比原节气 —— 年柱、月柱、起运岁数、首步大运逐项相同;日柱、时柱不动;
//   ③ 字面锚:北京 1990-02-09 10:00 平移 9.8 天,立春挪到 02-14 → 己巳年丁丑月(不调整是庚午年戊寅月);
//   ④ 八字页 / AI 无头重算按记录里的值发;旧记录载入保留 1;择日底板缺省 0;
//   ⑤ 快照如实写平移了几天;缺省 0 的快照这一行逐字不变。
import moment from 'moment';
import astroModel from '../../models/astro';
import BaZi, { buildBaziSnapshotForParams } from '../../components/cntradition/BaZi';
import BaziZeriMain from '../../components/zeri/BaziZeriMain';
import { buildChartBaziParams } from '../aiAnalysisContext/chartParams';
import { applyRecordToFields } from '../recordFieldsRestore';
import { buildLocalBaziResult, latitudeJieqiShiftDays, baziAdjustJieqiValue } from '../baziLunarLocal';

const P = { date: '1990-02-09', time: '10:00:00', zone: '+08:00', lon: '116e24', lat: '39n54', gpsLon: 116.4, gpsLat: 39.9,
	gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, phaseType: 0, godKeyPos: '年' };

function fieldsWith(adjustJieqi){
	const f = {}; Object.keys(astroModel.state.fields).forEach((k)=>{ f[k] = { ...astroModel.state.fields[k] }; });
	const dt = moment(`${P.date} ${P.time}`, 'YYYY-MM-DD HH:mm:ss'); dt.zone = P.zone; dt.ad = 1;
	const mk = ()=>Object.assign(dt.clone(), { zone: P.zone, ad: 1 });
	f.date = { ...f.date, value: mk() }; f.time = { ...f.time, value: mk() }; f.zone = { ...f.zone, value: P.zone };
	f.lon = { ...f.lon, value: P.lon }; f.lat = { ...f.lat, value: P.lat }; f.gpsLon = { ...(f.gpsLon || {}), value: P.gpsLon }; f.gpsLat = { ...(f.gpsLat || {}), value: P.gpsLat };
	f.adjustJieqi = { ...(f.adjustJieqi || { name: ['adjustJieqi'] }), value: adjustJieqi };
	return f;
}
const gz = (c)=>[c.year, c.month, c.day, c.time].map((x)=>x.ganzi);
// 出生时刻往前挪 days 天(钟表),拆回 date / time —— 按 UTC 算,不让本机时区的夏令时切换混进来
function shiftBack(p, days){
	const t = moment.utc(`${p.date} ${p.time}`, 'YYYY-MM-DD HH:mm:ss').subtract(Math.round(days * 86400), 'seconds');
	return { ...p, date: t.format('YYYY-MM-DD'), time: t.format('HH:mm:ss') };
}

describe('节气按纬度调整:平移天数', ()=>{
	test('北纬 (纬度−35)×2、南纬 (纬度+35)×2;回归线以内、极圈以外、缺纬度、没开都不调', ()=>{
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '40n00' })).toBeCloseTo(10, 9);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '30n00' })).toBeCloseTo(-10, 9);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '40s00' })).toBeCloseTo(-10, 9);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '30s00' })).toBeCloseTo(10, 9);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '39n54' })).toBeCloseTo(9.8, 9);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '23n08' })).toBe(0);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, lat: '69n39' })).toBe(0);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1, gpsLat: 45 })).toBeCloseTo(20, 9);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 1 })).toBe(0);
		expect(latitudeJieqiShiftDays({ adjustJieqi: 0, lat: '40n00' })).toBe(0);
		expect(latitudeJieqiShiftDays({ lat: '40n00' })).toBe(0);
	});
	test('取值单源只认 1', ()=>{
		expect(baziAdjustJieqiValue(1)).toBe(1);
		expect(baziAdjustJieqiValue('1')).toBe(1);
		expect(baziAdjustJieqiValue(true)).toBe(1);   // 计算服务按布尔读,true 即开
		[0, '0', undefined, null, '', 2, false].forEach((v)=>expect(baziAdjustJieqiValue(v)).toBe(0));
	});
});

describe('节气按纬度调整:引擎', ()=>{
	test('字面锚:北京 1990-02-09 10:00 —— 不调整 庚午 戊寅;按纬度调整(推后 9.8 天,立春到 02-14)己巳 丁丑,日柱时柱不变', ()=>{
		const a = gz(buildLocalBaziResult({ ...P, adjustJieqi: 0 }).bazi.fourColumns);
		const b = gz(buildLocalBaziResult({ ...P, adjustJieqi: 1 }).bazi.fourColumns);
		expect(a.slice(0, 2)).toEqual(['庚午', '戊寅']);
		expect(b.slice(0, 2)).toEqual(['己巳', '丁丑']);
		expect(b.slice(2)).toEqual(a.slice(2));
	});
	// 节气推后 D ≡ 出生前挪 D 比原节气:年 / 月柱、起运岁数、首步大运逐项相同(多纬度、多时间算法、两种交节比较、南北半球、男女)。
	// 纬度取平移整数天的(35° ± 半度的整数倍):起运按「一时辰折十日」先各取两头的时辰序号再相减,平移带零头时,
	// 「出生挪」与「节气挪」两种挪法的时辰切点不同,会差一个时辰(十日)—— 那是取整颗粒度,不是平移错
	const CASES = [
		{ date: '1990-02-09', time: '10:00:00', lat: '40n00', gpsLat: 40, lon: '116e24', zone: '+08:00' },   // 推后 10 天
		{ date: '2024-03-10', time: '12:00:00', lat: '45n30', gpsLat: 45.5, lon: '126e38', zone: '+08:00' },  // 推后 21 天
		{ date: '2024-03-01', time: '08:00:00', lat: '28n00', gpsLat: 28, lon: '112e58', zone: '+08:00' },    // 提前 14 天
		{ date: '2023-07-20', time: '18:30:00', lat: '33s30', gpsLat: -33.5, lon: '151e12', zone: '+10:00' }, // 推后 3 天
		{ date: '2023-05-02', time: '18:30:00', lat: '41s00', gpsLat: -41, lon: '174e46', zone: '+12:00' },   // 提前 12 天
		{ date: '2001-11-15', time: '03:15:00', lat: '55n30', gpsLat: 55.5, lon: '37e37', zone: '+03:00' },   // 推后 41 天
	];
	CASES.forEach((c)=>{
		[1, 0, 3].forEach((timeAlg)=>{
			['apparent', 'absolute'].forEach((jieqiFrame)=>{
				[1, 0].forEach((gender)=>{
					test(`${c.date} ${c.lat} timeAlg=${timeAlg} ${jieqiFrame} gender=${gender}`, ()=>{
						const base = { ...P, ...c, timeAlg, jieqiFrame, gender };
						const days = latitudeJieqiShiftDays({ adjustJieqi: 1, lat: c.lat });
						expect(days).not.toBe(0);
						const on = buildLocalBaziResult({ ...base, adjustJieqi: 1 }).bazi;
						const ref = buildLocalBaziResult({ ...shiftBack(base, days), adjustJieqi: 0 }).bazi;
						const off = buildLocalBaziResult({ ...base, adjustJieqi: 0 }).bazi;
						expect(gz(on.fourColumns).slice(0, 2)).toEqual(gz(ref.fourColumns).slice(0, 2));
						expect(gz(on.fourColumns).slice(2)).toEqual(gz(off.fourColumns).slice(2));
						if(timeAlg === 0 && jieqiFrame === 'apparent'){
							// 真太阳时档在视时坐标里比:对照盘出生挪了 D 天,均时差随日期变,视时的时辰切点跟着动 —— 至多差一个时辰(十日)
							const days = (t)=>{ const m = /(\d+)年(\d+)个月(\d+)天/.exec(t || ''); return m ? Number(m[1]) * 360 + Number(m[2]) * 30 + Number(m[3]) : NaN; };
							expect(Math.abs(days(on.directInfo) - days(ref.directInfo))).toBeLessThanOrEqual(10);
						}else{
							expect(on.directInfo).toBe(ref.directInfo);
						}
						expect(on.direction[0] && on.direction[0].ganzi).toBe(ref.direction[0] && ref.direction[0].ganzi);
					});
				});
			});
		});
	});
	test('回归线以内(广州)开不开逐项相同', ()=>{
		const g = { ...P, date: '2024-02-05', lat: '23n08', gpsLat: 23.13, lon: '113e16' };
		const a = buildLocalBaziResult({ ...g, adjustJieqi: 0 }).bazi;
		const b = buildLocalBaziResult({ ...g, adjustJieqi: 1 }).bazi;
		expect(gz(b.fourColumns)).toEqual(gz(a.fourColumns));
		expect(b.directInfo).toBe(a.directInfo);
	});
});

describe('节气按纬度调整:发出的参数与载入', ()=>{
	test('八字页 genParams 按 fields 里的值发', ()=>{
		[0, 1].forEach((v)=>{
			const fields = fieldsWith(v);
			const params = BaZi.prototype.genParams.call({ props: { fields }, state: { baziOpt: {} } }, fields);
			expect(params.adjustJieqi).toBe(v);
		});
	});
	test('AI 无头重算按记录里的值发', ()=>{
		const record = { birth: `${P.date} ${P.time}`, zone: P.zone, lon: P.lon, lat: P.lat, gpsLon: P.gpsLon, gpsLat: P.gpsLat, gender: 1 };
		expect(buildChartBaziParams({ ...record, adjustJieqi: 1 }).adjustJieqi).toBe(1);
		expect(buildChartBaziParams({ ...record, adjustJieqi: 0 }).adjustJieqi).toBe(0);
		expect(buildChartBaziParams(record).adjustJieqi).toBe(0);
	});
	test('八字择日内嵌页的底板 fields 缺省 0', ()=>{
		const host = { state: { pickText: `${P.date} ${P.time}`, geo: { zone: P.zone, lon: P.lon, lat: P.lat, gpsLon: P.gpsLon, gpsLat: P.gpsLat }, options: {}, embedPatch: null } };
		const fields = BaziZeriMain.prototype.buildFields.call(host, false);
		expect(fields.adjustJieqi.value).toBe(0);
	});
	test('旧记录载入:存着 1 就还原成 1', ()=>{
		const out = applyRecordToFields({ adjustJieqi: { name: ['adjustJieqi'], value: 0 } }, { adjustJieqi: 1 });
		expect(out.adjustJieqi.value).toBe(1);
	});
});

describe('节气按纬度调整:快照', ()=>{
	test('开了写实际平移天数与方向;四柱随之', async ()=>{
		const s1 = await buildBaziSnapshotForParams({ ...P, adjustJieqi: 1 });
		expect(s1).toMatch(/节气修正：节气按纬度调整（以北纬 \/ 南纬 35° 为准，每度 2 天：本盘节气整体推后 9\.8 天/);
		expect(s1).toMatch(/己巳/);
	});
	test('开了但纬度在回归线以内:如实写不平移', async ()=>{
		const s = await buildBaziSnapshotForParams({ ...P, lat: '23n08', gpsLat: 23.13, adjustJieqi: 1 });
		expect(s).toMatch(/节气修正：节气按纬度调整（出生纬度在回归线以内或极圈以外，节气不平移）/);
	});
	test('缺省 0 的快照这一行逐字不变', async ()=>{
		const s0 = await buildBaziSnapshotForParams({ ...P, adjustJieqi: 0 });
		expect(s0.split('\n').filter((l)=>l.indexOf('节气修正') >= 0)).toEqual(['节气修正：不调整节气']);
	});
});
