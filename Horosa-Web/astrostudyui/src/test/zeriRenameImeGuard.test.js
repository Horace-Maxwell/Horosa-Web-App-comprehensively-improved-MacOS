// 回归(修前的症状):择日「方案管理」改名框没有输入法组字守卫 —— 组字中按 Esc(收候选窗)整个改名被取消;组字中按回车(上屏拼音)直接按半截字存名。
// 对照:同仓 useEscapeClose / VerifyForms.TitleEdit / 典籍阅读器都判 isComposing || keyCode 229。
import React from 'react';
import ReactDOM from 'react-dom';
import { act, Simulate } from 'react-dom/test-utils';
import { ZeriSchemeManager } from '../components/zeri/ZeriSchemeKit';

beforeAll(()=>{ global.React = React; if(!window.matchMedia){ window.matchMedia = ()=>({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} }); } });

function mkStore(renames){
	const schemes = [{ id: 's1', name: '旧名', savedAt: Date.now(), tree: { op: 'and', children: [] } }];
	return { listSchemes: ()=>schemes, listHistory: ()=>[], planRename: ()=>({ replaced: null }), renameScheme: (id, t)=>{ renames.push(t); schemes[0].name = t; return { ok: true }; }, importSchemes(){}, exportSchemes(){}, deleteScheme(){} };
}
async function mount(store){
	const host = document.createElement('div'); document.body.appendChild(host);
	await act(async ()=>{ ReactDOM.render(<ZeriSchemeManager store={store} exportBaseName="x" onApply={()=>{}} describe={()=>({})} allLabel="全部" onBack={()=>{}} height={400} />, host); });
	const btn = Array.from(host.querySelectorAll('button')).find((b)=>b.textContent.replace(/\s/g, '') === '改名');
	await act(async ()=>{ btn.click(); });
	return host;
}

it('组字中的 Esc / 回车应归输入法', async ()=>{
	const renames = [];
	let host = await mount(mkStore(renames));
	let input = host.querySelector('input[aria-label="方案的新名字"]');
	await act(async ()=>{ Simulate.change(input, { target: { value: '旧名wo de' } }); });
	// 组字中按 Esc(WebKit:keyCode 229)
	await act(async ()=>{ Simulate.keyDown(input, { key: 'Escape', keyCode: 229, nativeEvent: { isComposing: true } }); });
	const stillEditingAfterImeEsc = !!host.querySelector('input[aria-label="方案的新名字"]');
	ReactDOM.unmountComponentAtNode(host); host.remove();

	host = await mount(mkStore(renames));
	input = host.querySelector('input[aria-label="方案的新名字"]');
	await act(async ()=>{ Simulate.change(input, { target: { value: '旧名wo de' } }); });
	await act(async ()=>{ Simulate.keyDown(input, { key: 'Enter', keyCode: 229, nativeEvent: { isComposing: true } }); });
	void(JSON.stringify({ stillEditingAfterImeEsc, savedNamesOnImeEnter: renames }));
	ReactDOM.unmountComponentAtNode(host); host.remove();
	expect(stillEditingAfterImeEsc).toBe(true);
	expect(renames).toEqual([]);
});
