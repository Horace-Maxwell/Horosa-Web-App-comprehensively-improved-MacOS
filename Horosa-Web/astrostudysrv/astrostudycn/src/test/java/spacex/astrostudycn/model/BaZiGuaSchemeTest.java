package spacex.astrostudycn.model;

import org.junit.Assert;
import org.junit.Test;

import spacex.astrostudy.constants.PhaseType;
import spacex.astrostudy.model.FourColumns;
import spacex.astrostudy.model.GanZi;
import spacex.astrostudycn.constants.TimeZiAlg;

/**
 * 卦释配卦:缺省天干按纳甲(gua.json「干支」);setGuaScheme("fangwei") = 天干按方位(gua.json「干支方位」),
 * 戊己按月令寄四维、胎元看胎元自己的地支。地支两法相同。需本地 Python 计算服务(127.0.0.1:8899)在线。
 */
public class BaZiGuaSchemeTest {

	private static FourColumns cols(String birth, String scheme) {
		BaZiDirect bz = new BaZiDirect(1, birth, "+08:00", "120e00", "30n00", TimeZiAlg.DirectTime, false, "年", true, true, false, true, false);
		if (scheme != null) {
			bz.setGuaScheme(scheme);
		}
		bz.calculate(PhaseType.HuoTu);
		return bz.getFourColums();
	}

	private static String ganGua(GanZi gz) {
		return (String) gz.stem.gua.get("name");
	}

	private static String zhiGua(GanZi gz) {
		return (String) gz.branch.gua.get("name");
	}

	@Test
	public void fangweiTaiYuanUsesOwnBranchAndDefaultIsNajia() {
		// 1993-05-20:癸酉年 丁巳月,胎元戊申。方位法:丁配离、胎元戊逢申(秋)配乾;纳甲:丁兑、戊坎
		FourColumns najia = cols("1993-05-20 12:00:00", null);
		FourColumns fangwei = cols("1993-05-20 12:00:00", "fangwei");
		Assert.assertEquals("丁巳", fangwei.month.ganzi);
		Assert.assertEquals("戊申", fangwei.tai.ganzi);
		Assert.assertEquals("兑", ganGua(najia.month));
		Assert.assertEquals("坎", ganGua(najia.tai));
		Assert.assertEquals("离", ganGua(fangwei.month));
		Assert.assertEquals("乾", ganGua(fangwei.tai));
		Assert.assertEquals("兑", ganGua(cols("1993-05-20 12:00:00", "najia").month));
		// 地支两法同表
		Assert.assertEquals(zhiGua(najia.tai), zhiGua(fangwei.tai));
		Assert.assertEquals(zhiGua(najia.month), zhiGua(fangwei.month));
	}
}
