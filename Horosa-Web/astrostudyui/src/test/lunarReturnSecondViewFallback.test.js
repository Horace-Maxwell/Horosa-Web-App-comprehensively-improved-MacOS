// 回归(修前的症状):月亮返照页「显示」选了「第二返照盘」,换到没有第二次返照的月份后,盘区整块空白、下拉显示原始值 secsinglechart。
import React from 'react';
import ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

jest.mock('../components/astro/AstroChart', ()=>function AstroChartMock({ value }){ return <div data-mock-wheel="single">{value && value.tag}</div>; });
jest.mock('../components/astro/AstroDoubleChart', ()=>function AstroDoubleMock(){ return <div data-mock-wheel="double">double</div>; });
jest.mock('../components/astro/AstroDirectionForm', ()=>function FormMock({ extraControls }){ return <div data-mock-form="1">{extraControls}</div>; });
jest.mock('../components/astro/progPageLayout', ()=>{ const a = jest.requireActual('../components/astro/progPageLayout'); return { ...a, WheelSplit: ({ renderWheel, side })=>(<div>{renderWheel(600, 600)}{side}</div>) }; });
const mockResponses = [];
jest.mock('../utils/request', ()=>({ __esModule: true, default: jest.fn(()=>Promise.resolve(mockResponses.shift())) }));
import AstroLunarReturn from '../components/astro/AstroLunarReturn';

const NATAL = { params: { birth: '1990-05-05 12:00:00', zone: '+08:00', lon: '116e24', lat: '39n54', ad: 1, hsys: 0, zodiacal: 0 }, chart: { objects: [] } };
const ret = (tag, withSec)=>({ Result: { dirChart: { tag, objects: [] }, ...(withSec ? { secLuneReturn: { dirChart: { tag: tag + '-2', objects: [] } } } : {}) } });

beforeAll(()=>{ global.React = React; if(!window.matchMedia){ window.matchMedia = ()=>({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} }); } });
const flush = ()=>new Promise((r)=>setTimeout(r, 0));

it('第二返照盘视图在没有第二返照的月份不应空白', async ()=>{
	mockResponses.push(ret('jan', true), ret('feb', false));
	const host = document.createElement('div'); document.body.appendChild(host);
	let inst = null;
	await act(async ()=>{ ReactDOM.render(<AstroLunarReturn ref={(r)=>{ inst = r; }} value={NATAL} height={760} />, host); await flush(); });
	await act(async ()=>{ inst.setState({ chartView: 'secsinglechart' }); });
	const wheelMonth1 = (host.querySelector('[data-mock-wheel]') || {}).textContent || null;
	// 用户在左栏把月份往后调一格 → 走同一条 requestData
	await act(async ()=>{ inst.requestData(); await flush(); });
	const wheelMonth2 = host.querySelector('[data-mock-wheel]');
	const selShown = (host.querySelector('.ant-select-selection-item') || {}).textContent;
	void(JSON.stringify({ wheelMonth1, wheelMonth2: wheelMonth2 ? wheelMonth2.textContent : null, chartView: inst.state.chartView, selectShows: selShown }));
	expect(wheelMonth2).not.toBe(null);
	ReactDOM.unmountComponentAtNode(host); host.remove();
});
