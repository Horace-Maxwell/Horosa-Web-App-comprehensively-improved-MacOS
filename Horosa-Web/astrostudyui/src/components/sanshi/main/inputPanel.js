// 三式合一页 · 左栏起盘设置面板
// 从 SanShiUnitedMain.js 按职责拆出的 SanShiUnitedMain 方法:this 仍是 SanShiUnitedMain 实例,门面里 mixinMethods(SanShiUnitedMain, …) 原样挂回原型(与写在类里等价)。
// 读源码的检查读「子模块 + 门面」全集(scripts/source-sets.json)。
import { XQButton as Button, XQSelect as Select, XQSideSection } from '../../xq-ui';
import * as AstroConst from '../../../constants/AstroConst';
import { PAIPAN_OPTIONS, ZHISHI_OPTIONS, YUEJIA_QIJU_OPTIONS, qijuMethodOptionsFor, qijuMethodSelectValue, KONG_MODE_OPTIONS, MA_MODE_OPTIONS, YIXING_OPTIONS, SCHOOL_OPTIONS, ZHIRUN_LEAP_OPTIONS, CHART_CATEGORY_OPTIONS, GODS_PRESET_OPTIONS, ANGAN_MODE_OPTIONS, JIGONG_MODE_OPTIONS, SHIFT_ZHIFU_OPTIONS, DAYJIA_JU_OPTIONS, KEJIA_FENDUN_OPTIONS, JINHAN_MENPAI_OPTIONS, YEARJIA_JU_OPTIONS, qijuMethodUsesJieqiFa, FEI_MEN_ZHONG_CAN_LABELS, MIX_LAYER_LABELS, mixLayerDefaultLabel, godsPresetApplies } from '../../dunjia/DunJiaCalc';
import DateTime from '../../comp/DateTime';
import SpaceTimePanel from '../../comp/SpaceTimePanel';
import { getHousesOption } from '../../comp/CompHelper';
import { TAIYI_STYLE_OPTIONS, TAIYI_ACCUM_OPTIONS, TAIYI_YEAR_BOUND_OPTIONS, TAIYI_DAY_CONST_OPTIONS } from '../core/TaiYiCore';
import { TIME_BASIS_OPTIONS as TAIYI_TIME_BASIS_OPTIONS } from '../../taiyi/TaiYiCalc';
import { TAIYI_SCHOOL_OPTIONS, normalizeTaiyiSchool } from '../../taiyi/core/taiyiSchool';
import { QimenOverlayFields, JianChuField } from '../../dunjia/QimenOverlayControls';
import { zeriLockProps } from '../../../divination/zeri/zeriPageCalibre';
import { ASC_RA_MODE_OPTIONS } from '../../../utils/ascRaMode';
import { GAME_TYPE_OPTIONS, TIME_ALG_OPTIONS, SEX_OPTIONS, GUIRENG_OPTIONS, LR_YUEJIANG_OPTIONS, LR_FENZHOUYE_OPTIONS, LR_SEHAI_METHOD_OPTIONS, LR_SEHAI_BOUNDARY_OPTIONS, LR_SHIRUKE_OPTIONS, LR_YEAR_SHENSHA_OPTIONS, LR_YINYANG_SYSTEM_OPTIONS, LR_TUWANG_OPTIONS, QIMEN_FENGJU_OPTIONS, SANSHI_PAGE_SETTINGS, DAY_SWITCH_OPTIONS } from './options';
import { normalizeTimeAlg } from './format';
const { Option, OptGroup } = Select;

export const inputPanelMethods = {
	renderInputPanel(){
		const fields = this.getActiveFields();
		const opt = this.state.options || {};
		let datetm = new DateTime();
		if(fields.date && fields.time){
			const str = `${fields.date.value.format('YYYY-MM-DD')} ${fields.time.value.format('HH:mm:ss')}`;
			datetm = datetm.parse(str, 'YYYY-MM-DD HH:mm:ss');
			if(fields.zone){
				datetm.setZone(fields.zone.value);
			}
		}
		return (
			<div className="horosa-sanshi-input-stack">
				<div className="horosa-side-panel-heading">
					<div>
						<div className="horosa-side-panel-title">三式设置</div>
						<div className="horosa-side-panel-subtitle">时间、地点与起盘选项</div>
					</div>
				</div>
				{/* [择日宿主] 左栏插槽(主三式页不传=零渲染) */}
				{typeof this.props.renderLeftExtra === 'function' ? this.props.renderLeftExtra() : null}
				<SpaceTimePanel
					fields={fields}
					value={datetm}
					onTimeChange={this.onTimeChanged}
					timeHook={this.timeHook}
					onGeoChange={this.changeGeo}
				/>
				{/* 观象左栏 P2:四 field-title 节各自收编 XQSideSection(原语义图标保留),每节一卡与 P1 母版同构。 */}
				<XQSideSection iconName="sliders" title="选项" storageKey="sanshi.options" className="horosa-sanshi-input-section">
					<div className="horosa-sanshi-select-grid">
						<label className="horosa-sanshi-select-field">
							<span>模式</span>
							<Select size="small" value={opt.mode} onChange={(v)=>this.onOptionChange('mode', v)}>
								{GAME_TYPE_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>时间算法</span>
							<Select size="small" value={normalizeTimeAlg(opt.timeAlg)} onChange={this.onTimeAlgChange}>
								{TIME_ALG_OPTIONS.map((item)=><Option key={`time_alg_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>性别</span>
							<Select size="small" value={opt.sex} onChange={this.onGenderChange}>
								{SEX_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>贵人体系</span>
							<Select size="small" value={opt.guireng} onChange={(v)=>this.onOptionChange('guireng', v)}>
								{GUIRENG_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>排盘</span>
							<Select size="small" value={opt.paiPanType} onChange={(v)=>this.onOptionChange('paiPanType', v)}>
								{PAIPAN_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>日界</span>
							<Select size="small" value={opt.after23NewDay} onChange={(v)=>this.onOptionChange('after23NewDay', v)}>
								{DAY_SWITCH_OPTIONS.map((item)=><Option key={`day_switch_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>值使</span>
							<Select disabled={['飞盘', '混合'].indexOf(opt.school || '转盘') >= 0} size="small" value={opt.zhiShiType} onChange={(v)=>this.onOptionChange('zhiShiType', v)}>
								{ZHISHI_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>黄道</span>
							<Select size="small" value={AstroConst.zodiacSelectValue(opt.zodiacal, opt.siderealAyanamsa)} onChange={(v)=>this.onAstroZodiacalChange(v)} dropdownMatchSelectWidth={false}>
								{AstroConst.groupOptions(AstroConst.buildZodiacOptions()).map((grp)=>(
									<OptGroup label={grp.group} key={grp.group}>
										{grp.items.map((item)=>(<Option value={item.value} key={item.value}>{item.label}</Option>))}
									</OptGroup>
								))}
							</Select>
						</label>
						{/* 宫制:原只活在右栏 display:none 块里(不可达),而它进 fields.hsys、
						    进重算指纹、也进存档 —— 只是用户无从修改。移到黄道旁可见,缺省(0)不变。 */}
						<label className="horosa-sanshi-select-field">
							<span>宫制</span>
							<Select size="small" value={opt.hsys} onChange={(v)=>this.onAstroFieldOptionChange('hsys', v)} dropdownMatchSelectWidth={false}>
								{getHousesOption(false, opt.hsys)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>外圈</span>
							<Select size="small" value={this.state.outerCoord} onChange={this.onOuterCoordChange}>
								<Option value="ecliptic">黄道</Option>
								<Option value="equatorial">赤道</Option>
							</Select>
						</label>
						{/* 上升取法只在外圈赤道分宫时起作用(黄道分宫按黄经,不读上升赤经) */}
						{this.state.outerCoord === 'equatorial' ? (
							<label className="horosa-sanshi-select-field">
								<span>上升取法</span>
								<Select size="small" value={this.state.ascRaMode} onChange={(v)=>this.onAscRaModeChange(v)} dropdownMatchSelectWidth={false}>
									{ASC_RA_MODE_OPTIONS.map((o)=>(<Option key={o.value} value={o.value}>{o.label}</Option>))}
								</Select>
							</label>
						) : null}
						<label className="horosa-sanshi-select-field">
							<span>虚实</span>
							<Select size="small" value={this.state.showWeakSolid ? 1 : 0} onChange={(v)=>{ if(this.usesSavedSettings()){ SANSHI_PAGE_SETTINGS.save({ showWeakSolid: v === 1 }); } this.setState({ showWeakSolid: v === 1 }); }}>
								<Option value={1}>显示</Option>
								<Option value={0}>隐藏</Option>
							</Select>
						</label>
					</div>

				</XQSideSection>

				{/* 奇门遁甲流派/起局补充(对齐独立·默认零回归):盘式 + 阴盘报数 + 封局 + 置闰天数 */}
				<XQSideSection iconName="qimen" title="奇门流派" storageKey="sanshi.qimen" className="horosa-sanshi-input-section">
					<div className="horosa-sanshi-select-grid">
						<label className="horosa-sanshi-select-field">
							<span>盘式</span>
							<Select size="small" value={opt.school || '转盘'} onChange={(v)=>this.onOptionChange('school', v)}>
								{SCHOOL_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						{/* 起局与独立奇门页同源(qijuMethodOptionsFor/SelectValue):
						    此前这里恒列 5 档且非时家整个禁用 → 年/月/日/刻家选不到「阴盘」(独立页可选),
						    且在时家选了阴盘再切年家会锁死在阴盘、报数定局继续生效却退不出去。 */}
						<label className="horosa-sanshi-select-field">
							<span>起局</span>
							<Select size="small" value={qijuMethodSelectValue(opt.paiPanType, opt.qijuMethod)} onChange={(v)=>this.onOptionChange('qijuMethod', v)} onSelect={(v)=>{ if(v === qijuMethodSelectValue(opt.paiPanType, opt.qijuMethod) && v !== opt.qijuMethod){ this.onOptionChange('qijuMethod', v); } }} dropdownMatchSelectWidth={false}>
								{qijuMethodOptionsFor(opt.paiPanType).map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						{opt.qijuMethod === 'shuzi' ? (
							<label className="horosa-sanshi-select-field" style={{ gridColumn: '1 / -1' }}>
								<span>报数</span>
								<input
									type="text"
									inputMode="numeric"
									value={opt.shuziReportNumber || ''}
									onChange={(e)=>this.onOptionChange('shuziReportNumber', e.target.value)}
									placeholder="阴盘起局:输入报数(各位求和÷9定局,余0作9)"
									style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid var(--horosa-border, rgba(255,255,255,0.18))', background: 'transparent', color: 'var(--horosa-text, inherit)' }}
								/>
							</label>
						) : null}
						<label className="horosa-sanshi-select-field">
							<span>空亡</span>
							<Select size="small" value={opt.kongMode} onChange={(v)=>this.onOptionChange('kongMode', v)}>
								{KONG_MODE_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>驿马</span>
							<Select size="small" value={opt.yimaMode} onChange={(v)=>this.onOptionChange('yimaMode', v)}>
								{MA_MODE_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>移星</span>
							<Select size="small" value={opt.shiftPalace} onChange={(v)=>this.onOptionChange('shiftPalace', v)}>
								{YIXING_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>封局</span>
							<Select size="small" value={opt.fengJu ? 1 : 0} onChange={(v)=>this.onOptionChange('fengJu', v === 1)}>
								{QIMEN_FENGJU_OPTIONS.map((item)=><Option key={`fengju_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						{/* 置闰天数只作用于「置闰」起局法下的时家 / 刻家(刻家初局沿时家定局链);年 / 月 / 日家与金函系不走此链 → 不显示 */}
						{opt.qijuMethod === 'zhirun' && qijuMethodUsesJieqiFa(opt.paiPanType === undefined || opt.paiPanType === null || opt.paiPanType === '' ? 3 : opt.paiPanType) ? (
							<label className="horosa-sanshi-select-field">
								<span>置闰天数</span>
								<Select size="small" value={opt.zhirunLeapDays || 9} optionLabelProp="label" onChange={(v)=>this.onOptionChange('zhirunLeapDays', v)} dropdownMatchSelectWidth={false}>
									{ZHIRUN_LEAP_OPTIONS.map((item)=><Option key={`zhirun_${item.value}`} value={item.value} label={item.short || item.label}>{item.label}</Option>)}
								</Select>
							</label>
						) : null}
						{opt.paiPanType === 0 ? (
							<label className="horosa-sanshi-select-field">
								<span>年家定局</span>
								<Select size="small" value={opt.yearJiaJu || 'sanyuan'} onChange={(v)=>this.onOptionChange('yearJiaJu', v)} dropdownMatchSelectWidth={false}>
									{YEARJIA_JU_OPTIONS.map((item)=><Option key={`yjj_${item.value}`} value={item.value}>{item.label}</Option>)}
								</Select>
							</label>
						) : null}
						{opt.paiPanType === 2 ? (
							<label className="horosa-sanshi-select-field">
								<span>日家定局</span>
								<Select size="small" value={opt.dayJiaJu || 'yiyuan'} onChange={(v)=>this.onOptionChange('dayJiaJu', v)} dropdownMatchSelectWidth={false}>
									{DAYJIA_JU_OPTIONS.map((item)=><Option key={`djj_${item.value}`} value={item.value}>{item.label}</Option>)}
								</Select>
							</label>
						) : null}
						{opt.paiPanType === 4 ? (
							<>
								<label className="horosa-sanshi-select-field">
									<span>刻家分遁</span>
									<Select size="small" value={opt.keJiaFenDun || 'zihou'} onChange={(v)=>this.onOptionChange('keJiaFenDun', v)} dropdownMatchSelectWidth={false}>
										{KEJIA_FENDUN_OPTIONS.map((item)=><Option key={`kjfd_${item.value}`} value={item.value}>{item.label}</Option>)}
									</Select>
								</label>
								<label className="horosa-sanshi-select-field">
									<span>子正换时</span>
									<Select size="small" value={opt.keZiZhengHuanShi ? 1 : 0} onChange={(v)=>this.onOptionChange('keZiZhengHuanShi', v === 1)}>
										<Option value={0}>子时23点起(默认)</Option>
										<Option value={1}>子正0点换时</Option>
									</Select>
								</label>
							</>
						) : null}
						{opt.paiPanType === 6 ? (
							<label className="horosa-sanshi-select-field">
								<span>八门排法</span>
								<Select size="small" value={opt.jinhanMenPai || 'book'} onChange={(v)=>this.onOptionChange('jinhanMenPai', v)} dropdownMatchSelectWidth={false}>
									{JINHAN_MENPAI_OPTIONS.map((item)=><Option key={`jhmp_${item.value}`} value={item.value}>{item.label}</Option>)}
								</Select>
							</label>
						) : null}
						{/* 三式缺口补齐:月家起局(此前只活在死面板)/盘类/相关人员——与独立页同语义 */}
						{opt.paiPanType === 1 ? (
							<label className="horosa-sanshi-select-field">
								<span>月家起局</span>
								<Select size="small" value={opt.yueJiaQiJuType} optionLabelProp="label" onChange={(v)=>this.onOptionChange('yueJiaQiJuType', v)} dropdownMatchSelectWidth={false}>
									{YUEJIA_QIJU_OPTIONS.map((item)=><Option key={`yjqj_${item.value}`} value={item.value} label={item.short || item.label}>{item.label}</Option>)}
								</Select>
							</label>
						) : null}
						<label className="horosa-sanshi-select-field">
							<span>八神取神</span>
							<Select size="small" value={opt.godsPreset || 'baihu_xuanwu'} disabled={!godsPresetApplies(opt)} title={godsPresetApplies(opt) ? undefined : '飞盘 / 神层取飞的九神按飞布本身取神,八神取神不起作用'} onChange={(v)=>this.onOptionChange('godsPreset', v)} dropdownMatchSelectWidth={false}>
								{GODS_PRESET_OPTIONS.map((item)=><Option key={`gp_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>中宫寄宫</span>
							<Select size="small" value={opt.jiGongMode || 'kun'} onChange={(v)=>this.onOptionChange('jiGongMode', v)} dropdownMatchSelectWidth={false}>
								{JIGONG_MODE_OPTIONS.map((item)=><Option key={`jg_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>暗干</span>
							<Select size="small" value={opt.anGanMode || 'off'} onChange={(v)=>this.onOptionChange('anGanMode', v)} dropdownMatchSelectWidth={false} optionLabelProp="label">
								{ANGAN_MODE_OPTIONS.map((item)=><Option key={`ag_${item.value}`} value={item.value} label={item.short || item.label}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>暗支(随暗干)</span>
							<Select size="small" value={opt.showAnZhi ? 1 : 0} onChange={(v)=>this.onOptionChange('showAnZhi', v === 1)}>
								<Option value={0}>不显示</Option>
								<Option value={1}>显示</Option>
							</Select>
						</label>
						{/* 寄干 / 天禽 / 推演显示 / 推演用神宫:与奇门页同一组控件;十二建星只在三式 */}
						<QimenOverlayFields opt={opt} onOptionChange={this.onOptionChange} fieldClass="horosa-sanshi-select-field" />
						<JianChuField opt={opt} onOptionChange={this.onOptionChange} fieldClass="horosa-sanshi-select-field" />
						<label className="horosa-sanshi-select-field">
							<span>空亡标注</span>
							<Select size="small" value={opt.kongMarkBoth ? 1 : 0} onChange={(v)=>this.onOptionChange('kongMarkBoth', v === 1)}>
								<Option value={0}>单一模式(默认)</Option>
								<Option value={1}>日空时空并标</Option>
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>四柱空亡</span>
							<Select size="small" value={opt.showAllKong ? 1 : 0} onChange={(v)=>this.onOptionChange('showAllKong', v === 1)}>
								<Option value={0}>不显示(默认)</Option>
								<Option value={1}>显示年月日时空</Option>
							</Select>
						</label>
						{/* 照独立页门控:移星=原宫时两档恒同,只在移星开启时显示 */}
						{opt.shiftPalace ? (
						<label className="horosa-sanshi-select-field">
							<span>移星值符</span>
							<Select size="small" value={opt.shiftZhiFuMode || 'follow'} onChange={(v)=>this.onOptionChange('shiftZhiFuMode', v)} dropdownMatchSelectWidth={false}>
								{SHIFT_ZHIFU_OPTIONS.map((item)=><Option key={`sz_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						) : null}
						{/* 飞盘细项(仅飞盘/混合盘式生效)——与独立页同语义 */}
						{(opt.school === '飞盘' || opt.school === '混合') ? (
							<>
							<label className="horosa-sanshi-select-field">
								<span>九星飞法</span>
								<Select size="small" value={opt.feiXingShun ? 1 : 0} onChange={(v)=>this.onOptionChange('feiXingShun', v === 1)}>
									<Option value={0}>阳顺阴逆(默认)</Option>
									<Option value={1}>两遁皆顺飞</Option>
								</Select>
							</label>
							<label className="horosa-sanshi-select-field">
								<span>九门飞法</span>
								<Select size="small" value={opt.feiMenShun ? 1 : 0} onChange={(v)=>this.onOptionChange('feiMenShun', v === 1)}>
									<Option value={0}>阳顺阴逆(默认)</Option>
									<Option value={1}>两遁皆顺飞</Option>
								</Select>
							</label>
							<label className="horosa-sanshi-select-field">
								<span>九神飞法</span>
								<Select size="small" value={opt.feiShenShun ? 1 : 0} onChange={(v)=>this.onOptionChange('feiShenShun', v === 1)}>
									<Option value={0}>阳顺阴逆(默认)</Option>
									<Option value={1}>两遁皆顺飞</Option>
								</Select>
							</label>
							<label className="horosa-sanshi-select-field">
								<span>中门飞宫</span>
								<Select size="small" value={opt.feiMenZhongCan === false ? 1 : 0} onChange={(v)=>this.onOptionChange('feiMenZhongCan', v === 0)}>
									<Option value={0}>{FEI_MEN_ZHONG_CAN_LABELS.on}</Option>
									<Option value={1}>{FEI_MEN_ZHONG_CAN_LABELS.off}</Option>
								</Select>
							</label>
							{/* 中门参与飞宫时此项无效 → 照独立页只在「不参与」时显示 */}
							{opt.feiMenZhongCan === false ? (
							<label className="horosa-sanshi-select-field">
								<span>中宫门位显示</span>
								<Select size="small" value={opt.feiMenZhongShow ? 1 : 0} onChange={(v)=>this.onOptionChange('feiMenZhongShow', v === 1)}>
									<Option value={0}>留空(默认)</Option>
									<Option value={1}>标「中」字样</Option>
								</Select>
							</label>
							) : null}
							</>
						) : null}
						{opt.school === '混合' ? (
							<>
								<label className="horosa-sanshi-select-field">
									<span>天盘层</span>
									<Select size="small" value={opt.mixTian || ''} onChange={(v)=>this.onOptionChange('mixTian', v)} dropdownMatchSelectWidth={false}>
										<Option value="">{mixLayerDefaultLabel('zhuan')}</Option>
										<Option value="zhuan">{MIX_LAYER_LABELS.zhuan}</Option>
										<Option value="fei">{MIX_LAYER_LABELS.fei}</Option>
									</Select>
								</label>
								<label className="horosa-sanshi-select-field">
									<span>九星层</span>
									<Select size="small" value={opt.mixXing || ''} onChange={(v)=>this.onOptionChange('mixXing', v)} dropdownMatchSelectWidth={false}>
										<Option value="">{mixLayerDefaultLabel('zhuan')}</Option>
										<Option value="zhuan">{MIX_LAYER_LABELS.zhuan}</Option>
										<Option value="fei">{MIX_LAYER_LABELS.fei}</Option>
									</Select>
								</label>
								<label className="horosa-sanshi-select-field">
									<span>八门层</span>
									<Select size="small" value={opt.mixMen || ''} onChange={(v)=>this.onOptionChange('mixMen', v)} dropdownMatchSelectWidth={false}>
										<Option value="">{mixLayerDefaultLabel('fei')}</Option>
										<Option value="zhuan">{MIX_LAYER_LABELS.zhuan}</Option>
										<Option value="fei">{MIX_LAYER_LABELS.fei}</Option>
									</Select>
								</label>
								<label className="horosa-sanshi-select-field">
									<span>九神层</span>
									<Select size="small" value={opt.mixShen || ''} onChange={(v)=>this.onOptionChange('mixShen', v)} dropdownMatchSelectWidth={false}>
										<Option value="">{mixLayerDefaultLabel('fei')}</Option>
										<Option value="zhuan">{MIX_LAYER_LABELS.zhuan}</Option>
										<Option value="fei">{MIX_LAYER_LABELS.fei}</Option>
									</Select>
								</label>
							</>
						) : null}
						<label className="horosa-sanshi-select-field">
							<span>盘类</span>
							<Select size="small" value={opt.chartCategory || 'shi'} onChange={(v)=>this.onOptionChange('chartCategory', v)}>
								{CHART_CATEGORY_OPTIONS.map((item)=><Option key={`cc_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field" style={{ gridColumn: '1 / -1' }}>
							<span>相关人员</span>
							<input
								type="text"
								value={opt.faRelatedPeople || ''}
								onChange={(e)=>this.onOptionChange('faRelatedPeople', e.target.value)}
								placeholder="生年天干(如 甲,丙):必护天干用"
								style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid var(--horosa-border, rgba(255,255,255,0.18))', background: 'transparent', color: 'var(--horosa-text, inherit)' }}
							/>
						</label>
					</div>

				</XQSideSection>

				{/* 太乙流派(对齐独立·默认全 default=从盘字节不变):博弈 + 计神/文昌/客算间辰/三基/游神五开关 */}
				<XQSideSection iconName="taiyi" title="太乙流派" storageKey="sanshi.taiyi" className="horosa-sanshi-input-section">
					<div className="horosa-sanshi-select-grid">
						{/* 盘式 / 古法公式:原只活在右栏 display:none 块里(不可达),现移到此处可见。
						    与独立太乙页同一常量源(TAIYI_STYLE_OPTIONS / TAIYI_ACCUM_OPTIONS),缺省 3 / 0 不变。
						    命法(style=5)不列:合一盘式不承载命法盘,独立页另有。 */}
						<label className="horosa-sanshi-select-field" title={zeriLockProps(this.props.zeriLocked, 'taiyiStyle', opt.taiyiStyle, this._zeriRestoredLocks).title}>
							<span>盘式</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.taiyiStyle} onChange={(v)=>this.onOptionChange('taiyiStyle', v)} disabled={!!zeriLockProps(this.props.zeriLocked, 'taiyiStyle', opt.taiyiStyle, this._zeriRestoredLocks).disabled}>
								{TAIYI_STYLE_OPTIONS.map((item)=><Option key={`ty_style_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>古法公式</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.taiyiAccum} onChange={(v)=>this.onOptionChange('taiyiAccum', v)}>
								{TAIYI_ACCUM_OPTIONS.map((item)=><Option key={`ty_acc_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						{/* 年月计交界 / 日计积日:与独立太乙页同源两项(三式同步) */}
						<label className="horosa-sanshi-select-field" title="年计、月计的积数随四柱（立春换年、交节换月）还是按农历（正月初一换年、农历月）；五福、游神、阳九、百六同用这一年">
							<span>年月计交界</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.taiyiYearBound || 'pillar'} onChange={(v)=>this.onOptionChange('taiyiYearBound', v)}>
								{TAIYI_YEAR_BOUND_OPTIONS.map((item)=><Option key={`ty_yb_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field" title="日计积日：与日辰同步（统宗、淘金歌取金镜积日）或各派原常数（统宗、金镜、淘金歌照原常数推）；太乙局两档都以书中实例为锚">
							<span>日计积日</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.taiyiDayConst || 'sync'} onChange={(v)=>this.onOptionChange('taiyiDayConst', v)}>
								{TAIYI_DAY_CONST_OPTIONS.map((item)=><Option key={`ty_dc_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field" title={zeriLockProps(this.props.zeriLocked, 'taiyiTimeBasis', opt.taiyiTimeBasis || 'direct', this._zeriRestoredLocks).title}>{/* 与独立太乙页同源的「时间基准」控件 */}
							<span>时间基准</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.taiyiTimeBasis || 'direct'} onChange={(v)=>this.onOptionChange('taiyiTimeBasis', v)} disabled={!!zeriLockProps(this.props.zeriLocked, 'taiyiTimeBasis', opt.taiyiTimeBasis || 'direct', this._zeriRestoredLocks).disabled}>
								{TAIYI_TIME_BASIS_OPTIONS.map((item)=><Option key={`ty_tb_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field" title={zeriLockProps(this.props.zeriLocked, 'gameTheory', opt.gameTheory === 1 ? 1 : 0, this._zeriRestoredLocks).title}>
							<span>博弈</span>
							<Select size="small" value={opt.gameTheory === 1 ? 1 : 0} onChange={(v)=>this.onOptionChange('gameTheory', v)} disabled={!!zeriLockProps(this.props.zeriLocked, 'gameTheory', opt.gameTheory === 1 ? 1 : 0, this._zeriRestoredLocks).disabled}>
								<Option value={0}>关闭</Option>
								<Option value={1}>开启</Option>
							</Select>
						</label>
						{/* 流派五轴与独立太乙页同(三式同步) */}
						{[['jishen', '计神方向'], ['wenchang', '文昌重留'], ['keJianChen', '客算间辰'], ['sanji', '三基起宫'], ['youshen', '游神方向']].map(([k, label])=>(
							<label className="horosa-sanshi-select-field" key={`ty-school-${k}`}>
								<span>{label}</span>
								<Select size="small" dropdownMatchSelectWidth={false} value={(opt.taiyiSchool || {})[k] || 'default'} onChange={(v)=>this.onOptionChange('taiyiSchool', { ...normalizeTaiyiSchool(opt.taiyiSchool), [k]: v }, { subKey: k })}>
									{TAIYI_SCHOOL_OPTIONS[k].map((it)=><Option key={it.value} value={it.value}>{it.label}</Option>)}
								</Select>
							</label>
						))}
					</div>

				</XQSideSection>

				{/* 大六壬流派(对齐独立·默认零回归):换将/分昼夜/涉害取舍·起讫·始入/年神排序/昼夜阳阴/土旺衰 */}
				<XQSideSection iconName="liureng" title="六壬流派" storageKey="sanshi.liureng" className="horosa-sanshi-input-section">
					<div className="horosa-sanshi-select-grid">
						<label className="horosa-sanshi-select-field">
							<span>换将</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.yueJiangMethod || 'zhongqi'} optionLabelProp="label" onChange={(v)=>this.onOptionChange('yueJiangMethod', v)}>
								{LR_YUEJIANG_OPTIONS.map((item)=><Option key={item.value} value={item.value} label={item.short || item.label}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>分昼夜</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.fenZhouYe || 'chenhun'} onChange={(v)=>this.onOptionChange('fenZhouYe', v)}>
								{LR_FENZHOUYE_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>涉害取舍</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.seHaiMethod || 'app'} onChange={(v)=>this.onOptionChange('seHaiMethod', v)}>
								{LR_SEHAI_METHOD_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>涉害起讫</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.seHaiBoundary || 'app'} onChange={(v)=>this.onOptionChange('seHaiBoundary', v)}>
								{LR_SEHAI_BOUNDARY_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>始入课</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.shiRuKe ? 1 : 0} onChange={(v)=>this.onOptionChange('shiRuKe', v === 1)}>
								{LR_SHIRUKE_OPTIONS.map((item)=><Option key={`shiruke_${item.value}`} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>年神排序</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.yearShenShaSort || 'sanyuan'} onChange={(v)=>this.onOptionChange('yearShenShaSort', v)}>
								{LR_YEAR_SHENSHA_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field" title={Number(opt.guireng) !== 0 ? '星历阳阴系只在贵人体系=六壬法贵人时生效;当前贵人体系下两档恒同' : undefined}>
							<span>昼夜阳阴归属</span>
							{/* 与独立六壬页同律置灰 */}
							<Select size="small" dropdownMatchSelectWidth={false} disabled={Number(opt.guireng) !== 0} value={opt.yinyangSystem || 'danmu'} onChange={(v)=>this.onOptionChange('yinyangSystem', v)}>
								{LR_YINYANG_SYSTEM_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
						<label className="horosa-sanshi-select-field">
							<span>土旺衰</span>
							<Select size="small" dropdownMatchSelectWidth={false} value={opt.tuWangShuai || 'siji'} onChange={(v)=>this.onOptionChange('tuWangShuai', v)}>
								{LR_TUWANG_OPTIONS.map((item)=><Option key={item.value} value={item.value}>{item.label}</Option>)}
							</Select>
						</label>
					</div>
				</XQSideSection>

				<div className="horosa-sanshi-action-row">
					<Button type="primary" onClick={this.clickPlot} loading={this.state.loading} disabled={this.state.loading}>起盘</Button>
					<Button onClick={this.clickSave}>保存</Button>
				</div>
			</div>
		);
	},
};
