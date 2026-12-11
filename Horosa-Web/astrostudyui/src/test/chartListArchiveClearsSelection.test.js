// 回归(修前的症状):命盘列表「归档」后选择没清(state 键写成 selectedRowKeys),批量条仍显示「已选 N 条」,
// 再点「导出选中(CSV)」导出的是整张列表而不是选中项。对照:CaseList.clickBatchFlag 清的是 selectedKeys。
import React from 'react';
import ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';

const mockFlag = jest.fn();
const mockAll = [
	{ cid: 'local-a', name: '甲', birth: '1990-01-01 12:00:00', creator: 'local' },
	{ cid: 'local-b', name: '乙', birth: '1991-01-01 12:00:00', creator: 'local' },
	{ cid: 'local-c', name: '丙', birth: '1992-01-01 12:00:00', creator: 'local' },
];
jest.mock('../utils/localcharts', ()=>{
	const actual = jest.requireActual('../utils/localcharts');
	return { ...actual, flagLocalChart: (...a)=>mockFlag(...a), listLocalCharts: ()=>mockAll.slice() };
});
const mockCsvRows = [];
jest.mock('../utils/recordExportLite', ()=>{
	const actual = jest.requireActual('../utils/recordExportLite');
	return { ...actual, recordsToCsv: (rows, kind)=>{ mockCsvRows.push(rows.map((r)=>r.cid)); return 'x'; } };
});
jest.mock('../utils/fileSave', ()=>({ saveBlobToBrowser: ()=>Promise.resolve({ ok: true }), describeSaveResult: ()=>({ type: 'info', text: '' }) }));

import ChartList from '../components/user/ChartList';

beforeAll(()=>{ global.React = React;
	if(!window.matchMedia){ window.matchMedia = ()=>({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} }); }
});

it('归档两条后:批量条应消失、选择应清空', async ()=>{
	const host = document.createElement('div'); document.body.appendChild(host);
	let inst = null;
	await act(async ()=>{ ReactDOM.render(<ChartList ref={(r)=>{ inst = r; }} charts={mockAll} dispatch={()=>{}} userInfo={null} />, host); });
	// 模拟表格勾选两条(与 rowSelection.onChange 同一写法)
	await act(async ()=>{ inst.setState({ selectedKeys: ['local-a', 'local-b'], selectedRows: [mockAll[0], mockAll[1]] }); });
	const barBefore = (host.textContent.match(/已选 \d+ 条/) || [null])[0];
	await act(async ()=>{ inst.clickBatchFlag('archived'); });
	const barAfter = (host.textContent.match(/已选 \d+ 条/) || [null])[0];
	void(JSON.stringify({
		flagCalls: mockFlag.mock.calls,
		barBefore, barAfter,
		stateAfter: { selectedKeys: inst.state.selectedKeys, selectedRows: inst.state.selectedRows, selectedRowKeys: inst.state.selectedRowKeys },
	}));
	// 批量条还在时点「导出选中(CSV)」
	await act(async ()=>{ inst.clickExportCsv(); });
	void(JSON.stringify({ csvExportedCids: mockCsvRows[0], stillShownBar: barAfter }));
	expect(barAfter).toBe(null);
	expect(inst.state.selectedKeys).toEqual([]);
	ReactDOM.unmountComponentAtNode(host); host.remove();
});
