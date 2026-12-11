// 本地兜底(后端失败 / 软失败时本机现算的农历与节气年表)只进本进程内存,不落本机持久层:
// 持久层没有过期,落了以后后端恢复也一直命中这份兜底。
const mockSetNongli = jest.fn();
const mockSetJieqiYear = jest.fn();
jest.mock('../localCalcCache', ()=>{
	const real = jest.requireActual('../localCalcCache');
	return { ...real, getNongliLocalCache: ()=>null, getJieqiYearLocalCache: ()=>null, setNongliLocalCache: (...a)=>mockSetNongli(...a), setJieqiYearLocalCache: (...a)=>mockSetJieqiYear(...a) };
});
const mockRequest = jest.fn();
jest.mock('../request', ()=>({ __esModule: true, default: (...a)=>mockRequest(...a) }));

const { fetchPreciseNongli, fetchPreciseJieqiYear } = require('../preciseCalcBridge');

describe('本地兜底不落持久层', ()=>{
	beforeEach(()=>{ mockSetNongli.mockClear(); mockSetJieqiYear.mockClear(); mockRequest.mockReset(); });
	it('农历:后端抛错 → 返回兜底、不写持久层', async ()=>{
		mockRequest.mockRejectedValue(new Error('down'));
		const r = await fetchPreciseNongli({ date: '2024/03/01', time: '12:00:00', zone: '+08:00', lon: '120e00', lat: '30n00', ad: 1 });
		expect(r).toBeTruthy();
		expect(mockSetNongli).not.toHaveBeenCalled();
	});
	it('农历:软失败(返回空)→ 兜底、不写持久层', async ()=>{
		mockRequest.mockResolvedValue(undefined);
		const r = await fetchPreciseNongli({ date: '2024/03/02', time: '12:00:00', zone: '+08:00', lon: '120e00', lat: '30n00', ad: 1 });
		expect(r).toBeTruthy();
		expect(mockSetNongli).not.toHaveBeenCalled();
	});
	it('农历:后端正常 → 写持久层(对照组)', async ()=>{
		mockRequest.mockResolvedValue({ ResultCode: 0, Result: { year: '甲辰', month: '正月', monthGanZi: '丙寅' } });
		await fetchPreciseNongli({ date: '2024/03/03', time: '12:00:00', zone: '+08:00', lon: '120e00', lat: '30n00', ad: 1 });
		expect(mockSetNongli).toHaveBeenCalledTimes(1);
	});
	it('节气年表:后端抛错 → 兜底不写持久层', async ()=>{
		mockRequest.mockRejectedValue(new Error('down'));
		await fetchPreciseJieqiYear({ year: 2024, zone: '+08:00', lon: '120e00', lat: '30n00' });
		expect(mockSetJieqiYear).not.toHaveBeenCalled();
	});
});
