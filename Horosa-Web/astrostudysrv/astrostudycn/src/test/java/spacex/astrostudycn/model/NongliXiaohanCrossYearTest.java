package spacex.astrostudycn.model;

import java.util.Arrays;
import java.util.List;

import org.junit.Assert;
import org.junit.Test;

import spacex.astrostudy.helper.NongliHelper;
import spacex.astrostudy.model.NongLi;

/**
 * 农历月柱与节气的三处回归。需本地 Python 计算服务(127.0.0.1:8899)在线。
 * ① 冬月(农历十一月)里过了小寒:月柱是丑月(此前这一支整个跳过,停在子月;2000–2030 年里约一半年份的一月上旬中招,
 *    同一响应里 nongli.monthGanZi 与八字月柱自相矛盾)。
 * ② 计算服务第 Y 年节气表从小寒排到冬至,首尾会落在相邻民用年:公元 999–1581 年小寒在前一年 12 月下旬,
 *    约公元前 1450 年以前冬至在次年 1 月。按日期所在年只查一张表会漏掉(当日交气为空、节后天数 / 月柱停在上一节)。
 * ③ 批量算(万年历一个月)同一天两个时刻:批内复用此前按日期认,第二个时刻拿到第一个的节后天数 / 月柱。
 */
public class NongliXiaohanCrossYearTest {

	private static NongLi nongli(int ad, String birth) {
		return NongliHelper.getNongLi(ad, birth, "+08:00", "120e00", false, true);
	}

	@Test
	public void afterXiaohanInTheEleventhLunarMonthIsChouMonth() {
		NongLi n = nongli(1, "2024-01-07 12:00:00");
		Assert.assertTrue(n.jiedelta, n.jiedelta.startsWith("小寒后第"));
		Assert.assertEquals("乙丑", n.monthGanZi);
	}

	@Test
	public void monthBranchFollowsTheJieAcrossThirtyOneYears() {
		int checked = 0;
		for(int y = 2000; y <= 2030; y++) {
			for(int d = 3; d <= 20; d++) {
				NongLi n = nongli(1, String.format("%d-01-%02d 12:00:00", y, d));
				String where = y + "-01-" + d + " " + n.jiedelta + " " + n.monthGanZi + " " + n.month;
				if(n.jiedelta.startsWith("小寒后")) {
					Assert.assertTrue(where, n.monthGanZi.endsWith("丑"));
					checked++;
				}else if(n.jiedelta.startsWith("大雪后") || n.jiedelta.startsWith("冬至后")) {
					Assert.assertTrue(where, n.monthGanZi.endsWith("子"));
				}
			}
		}
		Assert.assertTrue(checked > 300);
	}

	@Test
	public void julianEraXiaohanInLateDecemberIsFound() {
		// 1200 年表首项小寒在 1199-12-30;1200-12-29 08:49 交小寒(属 1201 年表)
		NongLi n = nongli(1, "1200-12-29 12:00:00");
		Assert.assertEquals("小寒", n.jieqi);
		Assert.assertEquals("小寒后第1天", n.jiedelta);
		Assert.assertEquals("己丑", n.monthGanZi);
		Assert.assertEquals("小寒", nongli(1, "1200-12-30 12:00:00").jieqiAtDayStart);
		Assert.assertEquals("小寒", nongli(1, "0999-12-31 14:00:00").jieqi);
	}

	@Test
	public void remoteBcWinterSolsticeInJanuaryIsFound() {
		// 公元前 1500 年表的冬至落在 -1499-01-02 18:13
		NongLi n = nongli(-1, "-1499-01-02 20:00:00");
		Assert.assertEquals("冬至", n.jieqi);
		Assert.assertEquals("冬至", nongli(-1, "-1499-01-03 12:00:00").jieqiAtDayStart);
	}

	@Test
	public void batchSameDayTwoTimesDoNotShareTheDayRow() {
		// 2024 小寒 01-06 04:49:同一天交节前后两个时刻
		List<NongLi> list = NongliHelper.getNongLiSeries(1, Arrays.asList("2024-01-06 01:00:00", "2024-01-06 23:00:00"), "+08:00", "120e00", false, true);
		Assert.assertTrue(list.get(0).jiedelta, list.get(0).jiedelta.startsWith("大雪后"));
		Assert.assertEquals("小寒后第1天", list.get(1).jiedelta);
		Assert.assertEquals("乙丑", list.get(1).monthGanZi);
	}

	@Test
	public void edgesOfTheDeclaredYearDomainResolve() {
		// 三表合查要取相邻年的表:前端声明的年份域两端(公元 16798 年末 / 公元前 12998 年初)要用到 16799 / 公元前 12999 年的表,
		// 计算服务的节气表覆盖到这两年,域内两端必须照常出结果(域外那一年农历月表本身就不支持)
		NongLi hi = nongli(1, "16798-12-28 12:00:00");
		Assert.assertNotNull(hi.monthGanZi);
		Assert.assertTrue(hi.jiedelta, hi.jiedelta.endsWith("天"));
		NongLi lo = nongli(-1, "-12998-01-03 12:00:00");
		Assert.assertNotNull(lo.monthGanZi);
		Assert.assertTrue(lo.jiedelta, lo.jiedelta.endsWith("天"));
	}
}
