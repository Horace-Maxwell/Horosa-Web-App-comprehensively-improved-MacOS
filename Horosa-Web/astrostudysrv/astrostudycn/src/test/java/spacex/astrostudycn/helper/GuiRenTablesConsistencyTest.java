package spacex.astrostudycn.helper;

import java.util.List;
import java.util.Map;

import org.junit.Assert;
import org.junit.Test;

import boundless.io.FileUtility;
import boundless.utility.JsonUtility;

/**
 * 两份贵人表同一口径:神煞表(gods.json,七政四余盘面的天乙 / 玉堂贵人)与六壬表(liureng.json DayGui / NightGui)
 * 十干的昼贵、夜贵逐一相等;同一天干的昼夜贵人不同支。不需要 Python 计算服务。
 */
public class GuiRenTablesConsistencyTest {

	private static final String[] GANS = { "甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸" };

	@SuppressWarnings("unchecked")
	private static Map<String, Object> rule(List<Map<String, Object>> rules, String name) {
		for (Map<String, Object> r : rules) {
			if (name.equals(r.get("name"))) {
				return (Map<String, Object>) r.get("rule");
			}
		}
		throw new AssertionError("gods.json 缺规则:" + name);
	}

	@Test
	@SuppressWarnings("unchecked")
	public void godsTableMatchesLiuRengDayAndNightGui() {
		String json = FileUtility.getStringFromClassPath("spacex/astrostudy/helper/gods.json");
		List<Map<String, Object>> rules = (List<Map<String, Object>>) (List<?>) JsonUtility.decodeList(json, Map.class);
		Map<String, Object> day = rule(rules, "天乙贵人/日贵");
		Map<String, Object> night = rule(rules, "玉堂贵人/夜贵");
		for (String gan : GANS) {
			String d = ((List<String>) day.get(gan)).get(0);
			String n = ((List<String>) night.get(gan)).get(0);
			Assert.assertEquals(gan + " 昼贵", LiuRengHelper.getGuiZi(gan, true), d);
			Assert.assertEquals(gan + " 夜贵", LiuRengHelper.getGuiZi(gan, false), n);
			Assert.assertNotEquals(gan + " 昼夜贵人同支", d, n);
		}
	}
}
