package spacex.astrostudy.helper;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/**
 * 人元司令(某干用事)按节后天数分段:节后第 N 天 = deltadays N−1(从 0 起)。每段最后一天仍属本段,
 * 第二天才轮到下一位(表 JieqiChef.json:立春 戊7 丙7 甲16、惊蛰 甲10 乙20)。不需要 Python 计算服务。
 */
public class NongliChefSegmentTest {

	@Test
	public void lastDayOfEachSegmentStaysWithItsOwnRuler() {
		assertEquals("戊", NongliHelper.chefGan("立春", 0));    // 第 1 天
		assertEquals("戊", NongliHelper.chefGan("立春", 6));    // 第 7 天(戊的最后一天)
		assertEquals("丙", NongliHelper.chefGan("立春", 7));    // 第 8 天
		assertEquals("丙", NongliHelper.chefGan("立春", 13));   // 第 14 天
		assertEquals("甲", NongliHelper.chefGan("立春", 14));   // 第 15 天
		assertEquals("甲", NongliHelper.chefGan("惊蛰", 9));    // 第 10 天
		assertEquals("乙", NongliHelper.chefGan("惊蛰", 10));   // 第 11 天
	}

	@Test
	public void beyondTheTableTakesTheLastSegmentAndUnknownTermIsNull() {
		assertEquals("甲", NongliHelper.chefGan("立春", 40));
		assertEquals(null, NongliHelper.chefGan("不存在的节", 3));
	}
}
