// 回归(修前的症状):事盘列表把视图从「平铺」切到「已归档」,不发查询(列表仍是未归档的那批);命盘列表同一操作会按 archivedOnly 重查。
import React from 'react';
import ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import ChartList from '../components/user/ChartList';
import CaseList from '../components/user/CaseList';

beforeAll(()=>{ global.React = React;
	if(!window.matchMedia){ window.matchMedia = ()=>({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} }); }
});

async function run(Comp, props){
	const host = document.createElement('div'); document.body.appendChild(host);
	const calls = [];
	let inst = null;
	await act(async ()=>{ ReactDOM.render(<Comp ref={(r)=>{ inst = r; }} {...props} dispatch={(a)=>calls.push(a)} />, host); });
	const before = calls.length;
	await act(async ()=>{ inst.onViewModeChange('archived'); });
	const after = calls.slice(before).map((a)=>({ type: a.type, archivedOnly: a.payload && a.payload.archivedOnly }));
	const viewMode = inst.state.viewMode;
	ReactDOM.unmountComponentAtNode(host); host.remove();
	return { viewMode, dispatchedAfterSwitch: after };
}

it('切到「已归档」视图应按 archivedOnly 重查', async ()=>{
	const chart = await run(ChartList, { charts: [], userInfo: null });
	const kase = await run(CaseList, { cases: [], userInfo: null });
	void(JSON.stringify({ ChartList: chart, CaseList: kase }));
	expect(kase.dispatchedAfterSwitch.length).toBeGreaterThan(0);
});
