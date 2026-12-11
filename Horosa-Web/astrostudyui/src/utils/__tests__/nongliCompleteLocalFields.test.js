// 别处拿到的农历(Java /chart 随盘下发 / 旧缓存条目)经 completeNongliLocalFields 补上随日界进位后的农历月日,
// 阴盘·时间起局在「23 点算第二天」那一小时与扫描判定同一天。曾:三式择日概览浮窗直接用 /chart 的农历,23:03 起出少一天的局。
import { completeNongliLocalFields } from '../preciseCalcBridge';

const params = (after23NewDay)=>({ date: '2006-05-23', time: '23:03:00', zone: '+08:00', ad: 1, lon: '120e00', lat: '30n00', timeAlg: 0, after23NewDay, lateZiHourUseNextDay: 1 });
const javaShape = { yearGanZi: '丙戌', monthGanZi: '癸巳', dayGanZi: '癸丑', time: '壬子', monthInt: 4, dayInt: 26 };

describe('completeNongliLocalFields', ()=>{
	it('「23 点算第二天」:补出进位后的农历日(四月廿七)', ()=>{
		const r = completeNongliLocalFields(javaShape, params(1));
		expect(r.dayBoundaryLunar).toEqual({ monthNum: 4, dayNum: 27, leap: false, yearGZ: '丙戌' });
		expect(r.dayGanZi).toBe('癸丑');   // 原有字段一字不动
	});
	it('「子正换日」:23 点仍是当天(四月廿六)', ()=>{
		expect(completeNongliLocalFields(javaShape, params(0)).dayBoundaryLunar).toEqual({ monthNum: 4, dayNum: 26, leap: false, yearGZ: '丙戌' });
	});
	it('除夕 23 点「23 点算第二天」:进位到正月初一,农历年干支随之换成新年(阴盘·时间起局的年支按农历年)', ()=>{
		// 2026-02-16 是除夕(乙巳年腊月廿九,无三十),次日 02-17 正月初一丙午年
		const eve = { date: '2026-02-16', time: '23:20:00', zone: '+08:00', ad: 1, lon: '120e00', lat: '30n00', timeAlg: 0, lateZiHourUseNextDay: 1 };
		const java = { yearGanZi: '乙巳', monthGanZi: '庚寅', dayGanZi: '丁亥', time: '庚子', monthInt: 12, dayInt: 29 };
		expect(completeNongliLocalFields(java, { ...eve, after23NewDay: 1 }).dayBoundaryLunar).toEqual({ monthNum: 1, dayNum: 1, leap: false, yearGZ: '丙午' });
		expect(completeNongliLocalFields(java, { ...eve, after23NewDay: 0 }).dayBoundaryLunar).toEqual({ monthNum: 12, dayNum: 29, leap: false, yearGZ: '乙巳' });
	});
	it('已带键的原样返回;空值原样', ()=>{
		const has = { ...javaShape, yearGZByLunar: '丙戌', dayBoundaryLunar: { monthNum: 1, dayNum: 1, leap: false } };
		expect(completeNongliLocalFields(has, params(1))).toBe(has);
		expect(completeNongliLocalFields(null, params(1))).toBe(null);
	});
});
