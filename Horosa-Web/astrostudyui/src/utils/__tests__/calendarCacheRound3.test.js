// 一轮真 bug 的前端回归:
//   ① 奇门日家定阴阳遁按「不晚于当日的最近一个至」:远古公元前冬至落到次年 1 月时不再整年判阳遁;公元 1 年夏至前认得到公元前 1 年冬至
//   ② 本命年干支 / 行年两层持久缓存的键带后端历法代次,且前端镜像与 Java NongliHelper.CALENDAR_CACHE_REV 相同
import fs from 'fs';
import path from 'path';
import { dayJiaHalfYear } from '../../components/dunjia/calc/juMeta';
import { dateKeyOf } from '../dateStrSafe';
import { CALENDAR_CACHE_REV } from '../localCalcCache';

const seed = (y, m, d)=>({ dateKey: dateKeyOf(y, m, d) });

describe('① 日家奇门阴阳遁:取不晚于当日的最近一个至', ()=>{
	// 后端年表约定:seeds[Y].冬至 = 第 Y 年表的冬至;公元前 2000 年前后冬至已漂到次年 1 月初
	const bc = {
		[-2001]: { 夏至: seed(-2001, 7, 11), 冬至: seed(-2000, 1, 5) },
		[-2000]: { 夏至: seed(-2000, 7, 11), 冬至: seed(-1999, 1, 5) },
		[-1999]: { 夏至: seed(-1999, 7, 11), 冬至: seed(-1998, 1, 5) },
	};
	it.each([
		[3, 1, true, -2000, 1, 5],
		[7, 15, false, -2000, 7, 11],
		[9, 1, false, -2000, 7, 11],
		[11, 30, false, -2000, 7, 11],
		[1, 3, false, -2001, 7, 11],
	])('公元前 2000 年 %i 月 %i 日 → 阳遁=%s', (m, d, yang, zy, zm, zd)=>{
		const r = dayJiaHalfYear(bc, { year: -2000, month: m, day: d });
		expect(r.yang).toBe(yang);
		expect(r.zhiSeed.dateKey).toBe(dateKeyOf(zy, zm, zd));
	});
	it('公元 1 年夏至前认得到公元前 1 年冬至(没有 0 年)', ()=>{
		const seeds = { [-1]: { 夏至: seed(-1, 6, 23), 冬至: seed(-1, 12, 22) }, 1: { 夏至: seed(1, 6, 23), 冬至: seed(1, 12, 22) } };
		const r = dayJiaHalfYear(seeds, { year: 1, month: 3, day: 1 });
		expect(r.yang).toBe(true);
		expect(r.zhiSeed && r.zhiSeed.dateKey).toBe(dateKeyOf(-1, 12, 22));
	});
	it('现代两种种子约定结果相同', ()=>{
		const backend = { 2023: { 夏至: seed(2023, 6, 21), 冬至: seed(2023, 12, 22) }, 2024: { 夏至: seed(2024, 6, 21), 冬至: seed(2024, 12, 21) } };
		const local = { 2024: { 夏至: seed(2024, 6, 21), 冬至: seed(2023, 12, 22) }, 2025: { 夏至: seed(2025, 6, 21), 冬至: seed(2024, 12, 21) } };
		[[3, 1, true], [6, 21, false], [12, 20, false], [12, 21, true], [12, 31, true]].forEach(([m, d, yang])=>{
			expect(`${m}-${d}:${dayJiaHalfYear(backend, { year: 2024, month: m, day: d }).yang}`).toBe(`${m}-${d}:${yang}`);
			expect(`${m}-${d}:${dayJiaHalfYear(local, { year: 2024, month: m, day: d }).yang}`).toBe(`${m}-${d}:${yang}`);
		});
	});
});

describe('② 本命年干支 / 行年持久键带历法代次', ()=>{
	it('前端镜像 = Java NongliHelper.CALENDAR_CACHE_REV', ()=>{
		const java = fs.readFileSync(path.resolve(__dirname, '../../../../astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java'), 'utf8');
		const m = /CALENDAR_CACHE_REV\s*=\s*"([^"]+)"/.exec(java);
		expect(m && m[1]).toBe(CALENDAR_CACHE_REV);
	});
	it('两层命名空间都拼上了代次', ()=>{
		const src = fs.readFileSync(path.resolve(__dirname, '../localCalcCache.js'), 'utf8');
		expect(src).toMatch(/BIRTH_GANZI_NS = `horosa\.localcalc\.birthGanzhi\.v1\.\$\{CALENDAR_CACHE_REV\}`/);
		expect(src).toMatch(/LIURENG_RUNYEAR_NS = `horosa\.localcalc\.liureng\.runyear\.v1\.\$\{CALENDAR_CACHE_REV\}`/);
	});
});
