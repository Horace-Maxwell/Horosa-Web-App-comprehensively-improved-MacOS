// 年 / 月 / 日计积数:本地引擎与计算服务逐值一致(立春 / 正月初一 / 节气换月 / 闰月前后都在内)。
// 真值夹具由计算服务一侧的 tests/test_taiyi_jishu_align.py 生成(积数随年柱、月柱、日柱同一交界)。
// 失败 = 两份引擎漂移,先查哪边改了积数,勿改夹具将就。
import { buildLocalNongliLite } from '../../../utils/baziLunarLocal';
import { liteToTaiyiNongli } from '../../../divination/zeri/taiyiZeriScanEngine';
import { calcTaiyi } from '../TaiYiCalc';
import rows from './taiyiJishuParity.fixture.json';

const NI_FROM_YIN = '寅丑子亥戌酉申未午巳辰卯'.split('');

function localPan(dateStr, timeStr, style, tn, extra){
	const lite = buildLocalNongliLite({ zone: '+08:00', ad: 1, date: dateStr, time: timeStr, gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 });
	const fields = { date: { value: { format: ()=>dateStr } }, time: { value: { format: ()=>timeStr } }, zone: { value: '+08:00' } };
	return calcTaiyi(fields, liteToTaiyiNongli(lite), { style, tn, sex: '男', timeBasis: 'direct', after23NewDay: 1, lateZiHourUseNextDay: 1, gameTheory: 0, ...(extra || {}) });
}

describe('太乙年 / 月 / 日计积数 本地引擎 == 计算服务', ()=>{
	it.each(rows.map((r)=>[r.date, r.time, r.acc]))('%s %s', (date, time, acc)=>{
		[0, 1, 2].forEach((style)=>{
			[0, 1, 2, 3].forEach((tn)=>{
				const p = localPan(date, time, style, tn);
				expect([style, tn, p.accNum]).toEqual([style, tn, acc[`${style}`][tn]]);
				// 统宗「四计皆同」:计神 = 入局积数除十二,命起寅逆行
				expect(p.jigod).toBe(NI_FROM_YIN[(((p.accNum - 1) % 12) + 12) % 12]);
			});
		});
	});
});

// 两个取法开关的非缺省档:年月计交界 = 按农历(年 / 月计,原引擎取法)、日计积日 = 各派原常数(日计)
describe('太乙积数 · 取法开关非缺省档 本地引擎 == 计算服务', ()=>{
	it.each(rows.map((r)=>[r.date, r.time, r.accLunar, r.accLiteral]))('%s %s', (date, time, accLunar, accLiteral)=>{
		[0, 1].forEach((style)=>{
			[0, 1, 2, 3].forEach((tn)=>{
				const p = localPan(date, time, style, tn, { yearBound: 'lunar' });
				expect([style, tn, 'lunar', p.accNum]).toEqual([style, tn, 'lunar', accLunar[`${style}`][tn]]);
			});
		});
		[0, 1, 2, 3].forEach((tn)=>{
			const p = localPan(date, time, 2, tn, { dayConst: 'literal' });
			expect([2, tn, 'literal', p.accNum]).toEqual([2, tn, 'literal', accLiteral['2'][tn]]);
		});
	});
	it('选项进入盘面标签与快照;缺省档快照不多一行', ()=>{
		const { buildTaiyiSnapshotText } = require('../TaiYiCalc');
		const r = rows.find((x)=>x.accLunar['0'][0] !== x.acc['0'][0]);
		const p0 = localPan(r.date, r.time, 0, 0);
		const p1 = localPan(r.date, r.time, 0, 0, { yearBound: 'lunar' });
		expect(p1.options.yearBoundLabel).toBe('按农历（正月初一换年、农历月）');
		expect(buildTaiyiSnapshotText(p0)).not.toMatch(/年月计交界|日计积日/);
		expect(buildTaiyiSnapshotText(p1)).toMatch(/年月计交界：按农历（正月初一换年、农历月）/);
		const d1 = localPan(r.date, r.time, 2, 0, { dayConst: 'literal' });
		expect(buildTaiyiSnapshotText(d1)).toMatch(/日计积日：各派原常数/);
		// 日计积日只管日计:时计盘不写这一行
		expect(buildTaiyiSnapshotText(localPan(r.date, r.time, 3, 0, { dayConst: 'literal' }))).not.toMatch(/日计积日/);
	});
});
