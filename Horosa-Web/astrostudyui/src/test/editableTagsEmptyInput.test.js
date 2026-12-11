// 回归(修前的症状):命盘 / 事盘编辑表单的「添加标签」:点开输入框什么都不填就点别处(失焦),也会往标签里加一个空串。
import React from 'react';
import ReactDOM from 'react-dom';
import { act, Simulate } from 'react-dom/test-utils';
import EditableTags from '../components/comp/EditableTags';

beforeAll(()=>{ global.React = React; });

it('空输入失焦不应加标签', async ()=>{
	const host = document.createElement('div'); document.body.appendChild(host);
	const changes = [];
	await act(async ()=>{ ReactDOM.render(<EditableTags newTagLabel="添加标签" needConfirm={true} value={['同事']} onChange={(v)=>changes.push(v)} />, host); });
	const add = Array.from(host.querySelectorAll('.ant-tag')).find((t)=>t.textContent.indexOf('添加标签') >= 0);
	await act(async ()=>{ add.click(); });
	const input = host.querySelector('input');
	await act(async ()=>{ Simulate.blur(input); });
	void(JSON.stringify({ onChangeCalls: changes }));
	ReactDOM.unmountComponentAtNode(host); host.remove();
	expect(changes).toEqual([]);
});
