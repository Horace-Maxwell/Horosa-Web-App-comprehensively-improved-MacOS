package spacex.astrostudycn.model;

import java.util.ArrayList;
import java.util.List;

import org.junit.Assert;
import org.junit.Test;

import spacex.astrostudy.helper.NongliHelper;
import spacex.astrostudy.model.NongLi;

/**
 * 公元前 1 年 / 公元 1 年交界(没有公元 0 年)逐日走一遍农历:查到的农历月始于公元前、而日期在公元后
 * (或反过来)时,节气相关字段必须仍按日期本身所在的年取 —— 当日 0 点当令的节气只在交气那天换、
 * 换成的正是前一天的「当日交气」,交气时刻的年份与日期同在交界的哪一侧一致。
 * 日期按前端的写法四位补零(-0001-12-23 / 0001-01-06);计算服务的节气 / 朔表写 -1 / 01 / 99,
 * 此前按字面比,公元 1000 年以前与公元前的「当日交气」「合朔时刻」一律查不到。需本地 Python 计算服务(127.0.0.1:8899)在线。
 */
public class NongliEraBoundaryAdTest {

	private static NongLi nongli(int ad, String birth) {
		return NongliHelper.getNongLi(ad, birth, "+08:00", "120e00", false, true);
	}

	private static List<String[]> boundaryDays() {
		List<String[]> days = new ArrayList<String[]>();
		for(int d = 1; d <= 30; d++) {
			days.add(new String[] {"-1", String.format("-0001-11-%02d 12:00:00", d)});
		}
		for(int d = 1; d <= 31; d++) {
			days.add(new String[] {"-1", String.format("-0001-12-%02d 12:00:00", d)});
		}
		for(int d = 1; d <= 31; d++) {
			days.add(new String[] {"1", String.format("0001-01-%02d 12:00:00", d)});
		}
		for(int d = 1; d <= 28; d++) {
			days.add(new String[] {"1", String.format("0001-02-%02d 12:00:00", d)});
		}
		return days;
	}

	@Test
	public void jieqiFieldsStayContinuousAcrossTheEraBoundary() {
		NongLi prev = null;
		int changes = 0;
		int newMoons = 0;
		for(String[] day : boundaryDays()) {
			int ad = Integer.parseInt(day[0]);
			NongLi n = nongli(ad, day[1]);
			String where = day[1];
			Assert.assertNotNull(where + " 当令节气为空", n.jieqiAtDayStart);
			Assert.assertNotNull(where + " 当令节气时刻为空", n.jieqiAtDayStartTime);
			Assert.assertNotNull(where + " 节后天数为空", n.jiedelta);
			// 当令节气的交气时刻不晚于当天(BC 侧时刻带负号,公元侧不带;交界后的一月当令的冬至 / 小寒可在公元前)
			boolean bcDay = ad < 0;
			boolean bcJieqi = n.jieqiAtDayStartTime.startsWith("-");
			if(!bcDay) {
				// 公元 1 年 1 月:冬至在公元前 1 年 12 月,其后节气都在公元 1 年
				if(bcJieqi) {
					Assert.assertTrue(where + " 当令的公元前节气只能是冬至,实为 " + n.jieqiAtDayStart, "冬至".equals(n.jieqiAtDayStart));
				}
			}else {
				Assert.assertTrue(where + " 公元前的日子不该当令公元后的节气: " + n.jieqiAtDayStartTime, bcJieqi);
			}
			if(prev != null && !prev.jieqiAtDayStart.equals(n.jieqiAtDayStart)) {
				changes++;
				Assert.assertEquals(where + " 当令节气换了,换成的应是前一天的当日交气", prev.jieqi, n.jieqiAtDayStart);
				Assert.assertEquals(where + " 交气时刻应与前一天的当日交气同一时刻", prev.jieqiTime, n.jieqiAtDayStartTime);
			}
			if(n.dayInt == 1) {
				newMoons++;
				Assert.assertNotNull(where + " 初一该带合朔时刻", n.moonTime);
			}
			if(n.jieqi != null) {
				Assert.assertEquals(where + " 当日交气的时刻应在同一侧", bcDay, n.jieqiTime.startsWith("-"));
			}
			prev = n;
		}
		// 11 月到次年 2 月底约有 8 个节气交替(小雪…雨水),少了说明某天取错了年
		Assert.assertTrue("交界前后四个月只换了 " + changes + " 次节气", changes >= 7);
		Assert.assertTrue("交界前后四个月只见到 " + newMoons + " 个初一", newMoons >= 3);
	}

	@Test
	public void paddedAndUnpaddedYearsGiveTheSameDay() {
		String[][] pairs = {
			{"-1", "-0001-12-23 12:00:00", "-1-12-23 12:00:00"},
			{"1", "0001-01-06 12:00:00", "1-01-06 12:00:00"},
			{"1", "0099-01-06 12:00:00", "99-01-06 12:00:00"},
			{"-1", "-0500-02-24 08:00:00", "-500-02-24 08:00:00"},
		};
		for(String[] p : pairs) {
			int ad = Integer.parseInt(p[0]);
			NongLi a = nongli(ad, p[1]);
			NongLi b = nongli(ad, p[2]);
			Assert.assertNotNull(p[1] + " 交气当天该有当日交气", a.jieqi);
			Assert.assertEquals(p[1], b.jieqi, a.jieqi);
			Assert.assertEquals(p[1], b.jieqiTime, a.jieqiTime);
			Assert.assertEquals(p[1], b.jieqiAtDayStart, a.jieqiAtDayStart);
			Assert.assertEquals(p[1], b.jiedelta, a.jiedelta);
			Assert.assertEquals(p[1], b.month, a.month);
			Assert.assertEquals(p[1], b.day, a.day);
		}
	}
}
