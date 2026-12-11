// 太乙「年月计交界」「日计积日」两个取法开关:请求体只在选了非缺省档、且这一档对这种盘式起作用时才带(缺省档请求体逐字不变);
// 命法盘两项都不涉,日计积日只管日计。本地引擎同一口径(命法盘的年神不随「按农历」改年)。
// 积数逐值对拍计算服务在 taiyiJishuParity(两档非缺省都在内)。
import moment from 'moment';
import { postKentang } from '../../../services/kentangPost';
import { fetchTaiyiPan, calcTaiyi, YEAR_BOUND_OPTIONS, DAY_CONST_OPTIONS, taiyiCalibreLines } from '../TaiYiCalc';
import { calcTaiyiPanFromKintaiyi } from '../core/TaiYiCore';
import { buildLocalNongliLite } from '../../../utils/baziLunarLocal';
import { liteToTaiyiNongli } from '../../../divination/zeri/taiyiZeriScanEngine';
import { TAIYI_PAGE_SETTINGS } from '../TaiYiMain';
import { TAIYI_FIELDS, SANSHI_UNITED_FIELDS } from '../../../utils/techniqueMountSettings/divinationFields';
import { SANSHI_PAGE_SETTINGS } from '../../sanshi/main/options';
import { DEFAULT_TAIYI_OPTIONS } from '../../../utils/aiAnalysisContext/catalog';

jest.mock('../../../services/kentangPost', ()=>({ postKentang: jest.fn() }));

// 2026-02-10 12:00 东八区:已过立春(02-04)、未到春节(02-17)→ 两档年不同
const fields = {
	date: { value: moment('2026-02-10', 'YYYY-MM-DD') },
	time: { value: moment('12:00:00', 'HH:mm:ss') },
	zone: { value: '+08:00' },
	lon: { value: '116e24' }, lat: { value: '39n54' },
	gpsLat: { value: 39.9 }, gpsLon: { value: 116.4 },
};
const nongli = { yearJieqi: '丙午', year: '乙巳', monthGanZi: '庚寅', dayGanZi: '己卯', time: '庚午', monthInt: 12, dayInt: 23 };

describe('请求体', ()=>{
	beforeEach(()=>{
		postKentang.mockReset();
		postKentang.mockResolvedValue({ palace16: [], ganzhi: { year: '丙午', month: '庚寅', day: '己卯', time: '庚午', minute: '' } });
	});
	const payloadOf = async (opt)=>{ await fetchTaiyiPan(fields, nongli, { tn: 0, timeBasis: 'direct', ...opt }); return postKentang.mock.calls[postKentang.mock.calls.length - 1][2]; };

	test('缺省档不带这两键(与加开关之前的请求体相同)', async ()=>{
		const p = await payloadOf({ style: 0 });
		expect(p).not.toHaveProperty('yearBound');
		expect(p).not.toHaveProperty('dayConst');
		const q = await payloadOf({ style: 2, yearBound: 'pillar', dayConst: 'sync' });
		expect(q).not.toHaveProperty('yearBound');
		expect(q).not.toHaveProperty('dayConst');
	});
	test('按农历:年 / 月 / 日 / 时计都带;命法不带', async ()=>{
		for(const style of [0, 1, 2, 3, 4]){
			expect([style, (await payloadOf({ style, yearBound: 'lunar' })).yearBound]).toEqual([style, 'lunar']);
		}
		expect(await payloadOf({ style: 5, yearBound: 'lunar' })).not.toHaveProperty('yearBound');
	});
	test('各派原常数:只有日计带', async ()=>{
		expect((await payloadOf({ style: 2, dayConst: 'literal' })).dayConst).toBe('literal');
		for(const style of [0, 1, 3, 4, 5]){
			expect([style, (await payloadOf({ style, dayConst: 'literal' })).dayConst]).toEqual([style, undefined]);
		}
	});
});

describe('本地引擎', ()=>{
	const acc = (opt)=>calcTaiyi(fields, nongli, { tn: 0, timeBasis: 'direct', sex: '男', ...opt });
	test('年计:按农历比随四柱少一年(立春后、春节前)', ()=>{
		expect(acc({ style: 0, yearBound: 'lunar' }).accNum).toBe(acc({ style: 0 }).accNum - 1);
	});
	// 年神(五福 / 大游 / 小游)只随「年」变。2025-01-31:春节(01-29)已过、立春(02-03)未到 → 随四柱是 2024 年、按农历是 2025 年;
	// 小游三年一宫,2025 年正好换宫(判据自证:两年那一组确实不同)
	const panAt = (date, opt)=>{
		const lite = buildLocalNongliLite({ zone: '+08:00', ad: 1, date, time: '12:00:00', gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 });
		const f = { date: { value: { format: ()=>date } }, time: { value: { format: ()=>'12:00:00' } }, zone: { value: '+08:00' } };
		return calcTaiyiPanFromKintaiyi(f, liteToTaiyiNongli(lite), { tn: 0, ...opt });
	};
	const gods = (p)=>[p.wufuNum, p.bigyoNum, p.smyoNum];
	test('时计:局数不变,年神按农历年取', ()=>{
		const y2024 = gods(panAt('2024-06-01', { style: 3 }));
		const y2025 = gods(panAt('2025-06-01', { style: 3 }));
		expect(y2024).not.toEqual(y2025);
		const a = panAt('2025-01-31', { style: 3 });
		const b = panAt('2025-01-31', { style: 3, yearBound: 'lunar' });
		expect(b.accNum).toBe(a.accNum);
		expect(gods(a)).toEqual(y2024);
		expect(gods(b)).toEqual(y2025);
	});
	test('命法:选了按农历也不改年', ()=>{
		const a = panAt('2025-01-31', { style: 5 });
		const b = panAt('2025-01-31', { style: 5, yearBound: 'lunar' });
		expect(gods(a)).toEqual(gods(panAt('2024-06-01', { style: 3 })));
		expect(gods(b)).toEqual(gods(a));
		expect(b.accNum).toBe(a.accNum);
	});
});

describe('四本账', ()=>{
	test('页面设置:两键可存、缺省 = 加开关之前的取法', ()=>{
		const d = TAIYI_PAGE_SETTINGS.defaults();
		expect(d.yearBound).toBe('pillar');
		expect(d.dayConst).toBe('sync');
		const s = SANSHI_PAGE_SETTINGS.defaults();
		expect(s.taiyiYearBound).toBe('pillar');
		expect(s.taiyiDayConst).toBe('sync');
	});
	test('挂载齿轮:太乙与三式合一同源选项;日计积日只在日计盘显示', ()=>{
		const yb = TAIYI_FIELDS.find((f)=>f.name === 'yearBound');
		const dc = TAIYI_FIELDS.find((f)=>f.name === 'dayConst');
		expect(yb.options.map((o)=>o.value)).toEqual(YEAR_BOUND_OPTIONS.map((o)=>o.value));
		expect(dc.options.map((o)=>o.value)).toEqual(DAY_CONST_OPTIONS.map((o)=>o.value));
		expect(dc.showWhen({ style: 2 })).toBe(true);
		expect(dc.showWhen({ style: 3 })).toBe(false);
		expect(yb.showWhen({ style: 5 })).toBe(false);
		const names = SANSHI_UNITED_FIELDS.map((f)=>f.name);
		expect(names).toEqual(expect.arrayContaining(['taiyiYearBound', 'taiyiDayConst']));
		expect(SANSHI_UNITED_FIELDS.find((f)=>f.name === 'taiyiDayConst').showWhen({ taiyiStyle: 2 })).toBe(true);
	});
	test('AI 重算缺省口径带两键缺省值', ()=>{
		expect(DEFAULT_TAIYI_OPTIONS.yearBound).toBe('pillar');
		expect(DEFAULT_TAIYI_OPTIONS.dayConst).toBe('sync');
	});
});

describe('三式合一太乙区', ()=>{
	const { computeMethods } = require('../../sanshi/main/compute');
	beforeEach(()=>{
		postKentang.mockReset();
		postKentang.mockResolvedValue({ source: 'kintaiyi', palace16: [], ganzhi: { year: '丙午', month: '庚寅', day: '己卯', time: '庚午', minute: '' } });
	});
	const payloadOf = async (options)=>{
		try{ await computeMethods.getKintaiyiPan.call({}, fields, nongli, options); }catch(e){ /* 只看请求体 */ }
		return postKentang.mock.calls[postKentang.mock.calls.length - 1][2];
	};
	test('三式页的年月计交界 / 日计积日照传给计算服务(与独立太乙页同一请求体)', async ()=>{
		const d = await payloadOf({ taiyiStyle: 2 });
		expect(d).not.toHaveProperty('yearBound');
		expect(d).not.toHaveProperty('dayConst');
		const p = await payloadOf({ taiyiStyle: 2, taiyiYearBound: 'lunar', taiyiDayConst: 'literal' });
		expect(p.yearBound).toBe('lunar');
		expect(p.dayConst).toBe('literal');
		// 时计盘:年月计交界照带(年神随它取年),日计积日不带
		const t = await payloadOf({ taiyiStyle: 3, taiyiYearBound: 'lunar', taiyiDayConst: 'literal' });
		expect(t.yearBound).toBe('lunar');
		expect(t).not.toHaveProperty('dayConst');
	});
});

describe('快照口径行(独立太乙页与三式合一页共用 taiyiCalibreLines)', ()=>{
	const pan = (o)=>({ options: { jiStyle: 2, yearBoundLabel: '按农历', dayConstLabel: '各派原常数', ...o } });
	test('缺省档不写;非缺省档且对该盘式起作用才写', ()=>{
		expect(taiyiCalibreLines(pan({ yearBound: 'pillar', dayConst: 'sync' }))).toEqual([]);
		expect(taiyiCalibreLines(pan({ yearBound: 'lunar', dayConst: 'literal' }))).toHaveLength(2);
		expect(taiyiCalibreLines(pan({ jiStyle: 3, yearBound: 'lunar', dayConst: 'literal' }))).toHaveLength(1);   // 时计:日计积日不写
		expect(taiyiCalibreLines(pan({ jiStyle: 5, yearBound: 'lunar', dayConst: 'sync' }))).toEqual([]);           // 命法:年月计交界不写
		expect(taiyiCalibreLines(null)).toEqual([]);
	});
});
