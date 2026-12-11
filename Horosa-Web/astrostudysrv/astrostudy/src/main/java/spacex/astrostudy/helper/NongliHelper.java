package spacex.astrostudy.helper;

import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.ArrayList;
import java.util.concurrent.ConcurrentHashMap;

import boundless.io.FileUtility;
import boundless.log.AppLoggers;
import boundless.log.QueueLog;
import boundless.types.Tuple;
import boundless.utility.ConvertUtility;
import boundless.utility.DateTimeUtility;
import boundless.utility.JsonUtility;
import boundless.utility.PositionUtility;
import boundless.utility.StringUtility;
import spacex.astrostudy.constants.FiveElement;
import spacex.astrostudy.constants.StemBranch;
import spacex.astrostudy.model.NongLi;
import spacex.astrostudy.model.RealSunTimeOffset;
import spacex.astrostudy.helper.BaZiHelper;
import spacex.astrostudy.helper.JdnHelper.RealDate;

public class NongliHelper {
	private static Map<String, String> lonMap = new HashMap<String, String>();
	private static Map<Integer, String> monthMap = new HashMap<Integer, String>();
	private static Map<Integer, String> dayMap = new HashMap<Integer, String>();
	private static Map<String, Integer> NongliMonth = new HashMap<String, Integer>();
	private static Map<String, Tuple<String, Integer>[]> jieqiChefMap = new HashMap<String, Tuple<String, Integer>[]>();
	private static Map<String, Map<String, Object>[]> localMonthCache = new ConcurrentHashMap<String, Map<String, Object>[]>();
	private static Map<String, JieqiYearData> localJieqiYearCache = new ConcurrentHashMap<String, JieqiYearData>();

	private static final class JieqiYearData {
		Map<String, Map<String, Object>> byDate = new HashMap<String, Map<String, Object>>();
		List<Map<String, Object>> jieList = new ArrayList<Map<String, Object>>();
		List<Map<String, Object>> allList = new ArrayList<Map<String, Object>>();   // 24 气全部(节与中气)
	}

	private static final class NongliBatchContext {
		Map<String, Map<String, Object>> dayCache = new HashMap<String, Map<String, Object>>();
		Map<String, Map<String, Object>[]> monthCache = new HashMap<String, Map<String, Object>[]>();
		Map<String, JieqiYearData> jieqiYearCache = new HashMap<String, JieqiYearData>();
	}
	

	static {
		lonMap.put("+00:00", "0e00");
		lonMap.put("+01:00", "15e00");
		lonMap.put("+02:00", "30e00");
		lonMap.put("+03:00", "45e00");
		lonMap.put("+04:00", "60e00");
		lonMap.put("+04:30", "67e30");
		lonMap.put("+05:00", "75e00");
		lonMap.put("+05:30", "82e30");
		lonMap.put("+06:00", "90e00");
		lonMap.put("+07:00", "105e00");
		lonMap.put("+08:00", "120e00");
		lonMap.put("+09:00", "135e00");
		lonMap.put("+10:00", "150e00");
		lonMap.put("+11:00", "165e00");
		lonMap.put("+12:00", "180e00");
		lonMap.put("-01:00", "15w00");
		lonMap.put("-02:00", "30w00");
		lonMap.put("-03:00", "45w00");
		lonMap.put("-04:00", "60w00");
		lonMap.put("-05:00", "75w00");
		lonMap.put("-05:30", "75w00");
		lonMap.put("-06:00", "90w00");
		lonMap.put("-07:00", "105w00");
		lonMap.put("-07:30", "112w30");
		lonMap.put("-08:00", "120w00");
		lonMap.put("-09:00", "135w00");
		lonMap.put("-10:00", "150w00");
		lonMap.put("-11:00", "165w00");
		
		monthMap.put(Calendar.JANUARY, "正月");
		monthMap.put(Calendar.FEBRUARY, "二月");
		monthMap.put(Calendar.MARCH, "三月");
		monthMap.put(Calendar.APRIL, "四月");
		monthMap.put(Calendar.MAY, "五月");
		monthMap.put(Calendar.JUNE, "六月");
		monthMap.put(Calendar.JULY, "七月");
		monthMap.put(Calendar.AUGUST, "八月");
		monthMap.put(Calendar.SEPTEMBER, "九月");
		monthMap.put(Calendar.OCTOBER, "十月");
		monthMap.put(Calendar.NOVEMBER, "冬月");
		monthMap.put(Calendar.DECEMBER, "腊月");

		NongliMonth.put("正月", 1);
		NongliMonth.put("二月", 2);
		NongliMonth.put("三月", 3);
		NongliMonth.put("四月", 4);
		NongliMonth.put("五月", 5);
		NongliMonth.put("六月", 6);
		NongliMonth.put("七月", 7);
		NongliMonth.put("八月", 8);
		NongliMonth.put("九月", 9);
		NongliMonth.put("十月", 10);
		NongliMonth.put("冬月", 11);
		NongliMonth.put("腊月", 12);
		
		
		dayMap.put(1, "初一");
		dayMap.put(2, "初二");
		dayMap.put(3, "初三");
		dayMap.put(4, "初四");
		dayMap.put(5, "初五");
		dayMap.put(6, "初六");
		dayMap.put(7, "初七");
		dayMap.put(8, "初八");
		dayMap.put(9, "初九");
		dayMap.put(10, "初十");
		dayMap.put(11, "十一");
		dayMap.put(12, "十二");
		dayMap.put(13, "十三");
		dayMap.put(14, "十四");
		dayMap.put(15, "十五");
		dayMap.put(16, "十六");
		dayMap.put(17, "十七");
		dayMap.put(18, "十八");
		dayMap.put(19, "十九");
		dayMap.put(20, "二十");
		dayMap.put(21, "廿一");
		dayMap.put(22, "廿二");
		dayMap.put(23, "廿三");
		dayMap.put(24, "廿四");
		dayMap.put(25, "廿五");
		dayMap.put(26, "廿六");
		dayMap.put(27, "廿七");
		dayMap.put(28, "廿八");
		dayMap.put(29, "廿九");
		dayMap.put(30, "三十");
		dayMap.put(-29, "初一");
		dayMap.put(-28, "初二");
		dayMap.put(-27, "初三");
		dayMap.put(-26, "初四");
		dayMap.put(-25, "初五");
		dayMap.put(-24, "初六");
		dayMap.put(-23, "初七");
		dayMap.put(-22, "初八");
		dayMap.put(-21, "初九");
		dayMap.put(-20, "初十");
		dayMap.put(-19, "十一");
		dayMap.put(-18, "十二");
		dayMap.put(-17, "十三");
		dayMap.put(-16, "十四");
		dayMap.put(-15, "十五");
		dayMap.put(-14, "十六");
		dayMap.put(-13, "十七");
		dayMap.put(-12, "十八");
		dayMap.put(-11, "十九");
		dayMap.put(-10, "二十");
		dayMap.put(-9, "廿一");
		dayMap.put(-8, "廿二");
		dayMap.put(-7, "廿三");
		dayMap.put(-6, "廿四");
		dayMap.put(-5, "廿五");
		dayMap.put(-4, "廿六");
		dayMap.put(-3, "廿七");
		dayMap.put(-2, "廿八");
		dayMap.put(-1, "廿九");
		dayMap.put(-30, "三十");
		
		try {
			String json = FileUtility.getStringFromClassPath("spacex/astrostudy/helper/JieqiChef.json");
			Map<String, Object> chefs = JsonUtility.toDictionary(json);
			for(Map.Entry<String, Object> entry : chefs.entrySet()) {
				List<Map<String, Object>> list = (List<Map<String, Object>>) entry.getValue();
				String key = entry.getKey();
				Tuple<String, Integer>[] tuples = new Tuple[list.size()];
				int i = 0;
				for(Map<String, Object> map : list) {
					for(String gan : map.keySet()) {
						int days = (int) map.get(gan);
						tuples[i] = new Tuple<String, Integer>(gan, days);
						break;
					}
					i++;
				}
				jieqiChefMap.put(key, tuples);
			}
		}catch(Exception e) {
			QueueLog.error(AppLoggers.ErrorLogger, e);
		}
	}
	
	private static String buildMonthCacheKey(String year, String zone) {
		return String.format("%s|%s", year, zone);
	}

	private static String buildJieqiYearCacheKey(String year, String zone, String lon) {
		return String.format("%s|%s|%s", year, zone, lon);
	}

	/**
	 * 日期串 → 只按年月日数值的比较键:计算服务的节气 / 朔表把公元 1–9 年写成两位(01)、10 年起不补零、公元前带负号(-500),
	 * 前端送来的是四位补零(0099 / -0500)。按字面比,公元 1000 年以前与公元前的日子永远对不上「当日交气」与「合朔时刻」。
	 * bc = 串里没带负号但已知在公元前(朔表的公元前月份只在 ad 字段标负)。认不出原样返回。
	 */
	static String civilDayKey(String date, boolean bc) {
		if(date == null) {
			return "";
		}
		java.util.regex.Matcher m = CIVIL_DAY.matcher(date.trim());
		if(!m.find()) {
			return date;
		}
		boolean neg = bc || !m.group(1).isEmpty();
		return String.format("%s%d-%02d-%02d", neg ? "-" : "", Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)), Integer.parseInt(m.group(4)));
	}

	private static final java.util.regex.Pattern CIVIL_DAY = java.util.regex.Pattern.compile("^(-?)(\\d{1,6})[-/](\\d{1,2})[-/](\\d{1,2})(?![\\d])");

	private static JieqiYearData getJieqiYearData(String year, String zone, int ad, String lon, NongliBatchContext ctx) {
		String key = buildJieqiYearCacheKey(year, zone, lon);
		if(ctx != null) {
			JieqiYearData data = ctx.jieqiYearCache.get(key);
			if(data != null) {
				return data;
			}
		}

		JieqiYearData local = localJieqiYearCache.get(key);
		if(local != null) {
			if(ctx != null) {
				ctx.jieqiYearCache.put(key, local);
			}
			return local;
		}

		Map<String, Object> params = new HashMap<String, Object>();
		if(ad < 0 && year.indexOf('-') != 0) {
			params.put("year", "-"+year);
		}else {
			params.put("year", year);
		}
		params.put("zone", zone);
		params.put("lat", "0n00");
		params.put("lon", lon);
		Map<String, Object> map = AstroHelper.getJieQiYear(params);
		JieqiYearData data = new JieqiYearData();
		List<Map<String, Object>> list = (List<Map<String, Object>>) map.get("jieqi24");
		for(Map<String, Object> jieqi : list) {
			String time = (String) jieqi.get("time");
			String[] parts = StringUtility.splitString(time, ' ');
			data.byDate.put(civilDayKey(parts[0], false), jieqi);
			data.allList.add(jieqi);
			
			boolean jieflag = (boolean) jieqi.get("jie");
			if(jieflag) {
				data.jieList.add(jieqi);
			}
		}

		localJieqiYearCache.put(key, data);
		if(ctx != null) {
			ctx.jieqiYearCache.put(key, data);
		}
		return data;
	}

	// 计算服务第 Y 年的节气表从小寒排到冬至,首尾可以落在相邻的民用年里:公元 999–1581 年小寒落在前一年 12 月下旬,
	// 约公元前 1450 年以前冬至落在次年 1 月。按日期所在民用年只查一张表会漏掉跨年的那一项(当日交气为空、
	// 节后天数 / 月柱 / 司令停在上一节),所以一律把上一年、本年、下一年三张表合起来按交气时刻排好再查。
	private static final Map<String, JieqiYearData> localJieqiSpanCache = new ConcurrentHashMap<String, JieqiYearData>();

	private static String neighborYear(int signedYear, int step) {
		int y = signedYear + step;
		if(y == 0) {
			y = step > 0 ? 1 : -1;   // 没有公元 0 年:公元前 1 年的下一年是公元 1 年
		}
		return String.valueOf(y);
	}

	private static JieqiYearData getJieqiSpan(String year, String zone, int ad, String lon, NongliBatchContext ctx) {
		int signed = ConvertUtility.getValueAsInt(year);
		if(ad < 0 && signed > 0) {
			signed = -signed;
		}
		String self = String.valueOf(signed);
		String key = "span|" + buildJieqiYearCacheKey(self, zone, lon);
		JieqiYearData span = ctx != null ? ctx.jieqiYearCache.get(key) : null;
		if(span == null) {
			span = localJieqiSpanCache.get(key);
		}
		if(span == null) {
			span = new JieqiYearData();
			for(String y : new String[] { neighborYear(signed, -1), self, neighborYear(signed, 1) }) {
				JieqiYearData d = getJieqiYearData(y, zone, y.startsWith("-") ? -1 : 1, lon, ctx);
				for(Map.Entry<String, Map<String, Object>> e : d.byDate.entrySet()) {
					span.byDate.putIfAbsent(e.getKey(), e.getValue());
				}
				span.allList.addAll(d.allList);
				span.jieList.addAll(d.jieList);
			}
			java.util.Comparator<Map<String, Object>> byJdn = (a, b) -> Double.compare((double) a.get("jdn"), (double) b.get("jdn"));
			span.allList.sort(byJdn);
			span.jieList.sort(byJdn);
			localJieqiSpanCache.put(key, span);
		}
		if(ctx != null) {
			ctx.jieqiYearCache.put(key, span);
		}
		return span;
	}

	private static Map<String, Object> getMonthJie(String year, String zone, int ad, String lon, double birthjdn, NongliBatchContext ctx){
		return lastJieqiBefore(getJieqiSpan(year, zone, ad, lon, ctx).jieList, birthjdn);
	}
	
	// 某一时刻(jdn)正当令的节气,节与中气都算:本年 24 气里交气时刻早于它的最后一个,本年没有就取上一年的。
	// 用处:前端本地节气表只覆盖公元 1–9999 年,域外(公元前 / 万年以后)靠计算服务给的「当日 0 点当令节气」
	// 加当日交气(jieqi / jieqiTime)比钟表时刻定当令节气 —— 此前域外只有 jiedelta「某节后第 N 天」,只认节、不认中气,
	// 中气到下一个节之间的半个月,按中气换将的月将(金口诀)晚一宫。
	private static Map<String, Object> getJieqiInEffect(String year, String zone, int ad, String lon, double jdn, NongliBatchContext ctx){
		return lastJieqiBefore(getJieqiSpan(year, zone, ad, lon, ctx).allList, jdn);
	}

	private static Map<String, Object> lastJieqiBefore(List<Map<String, Object>> list, double jdn){
		Map<String, Object> best = null;
		double bestJdn = -Double.MAX_VALUE;
		for(Map<String, Object> jieqi : list) {
			double j = (double) jieqi.get("jdn");
			if(j < jdn && j > bestJdn) {
				best = jieqi;
				bestJdn = j;
			}
		}
		return best;
	}

	private static String convertZoneToLon(String zone) {
		String[] parts = StringUtility.splitString(zone, ':');
		int degint =  ConvertUtility.getValueAsInt(parts[0]) * 15;
		double deg = 15 * (ConvertUtility.getValueAsInt(parts[1]) / 60.0);
		if(degint < 0) {
			deg = degint - deg;
		}else {
			deg = deg + degint;
		}
		String lon = PositionUtility.convertLonToStr(deg);
		return lon;
	}
		
	private static String getLonFromZone(String zone) {
		String lon = (String) lonMap.get(zone);
		if(lon == null) {
			lon = convertZoneToLon(zone);
		}
		return lon;
	}
	
	private static Map<String, Object>[] getNongliMonths(String year, String zone){
		return getNongliMonths(year, zone, null);
	}

	// 八字 / 六壬等控制器结果缓存的历法口径代次:这些结果缓存在本地文件里(1 天,跨版本保留),键里带上它;
	// 人元司令(某干用事):节后第 deltadays+1 天(deltadays 从 0 起)落在哪一段。段长按 JieqiChef.json 逐段累加,
	// 过了第 cnt 天才轮到下一位(deltadays < cnt);超出全表(节长于表)取末段。表里没有这个节 → null。
	static String chefGan(String jiestr, int deltadays) {
		Tuple<String, Integer>[] tuples = jieqiChefMap.get(jiestr);
		if(tuples == null || tuples.length == 0) {
			return null;
		}
		int cnt = 0;
		for(Tuple<String, Integer> tuple : tuples) {
			cnt += tuple.item2();
			if(deltadays < cnt) {
				return tuple.item1();
			}
		}
		return tuples[tuples.length - 1].item1();
	}

	// 历法口径一变就升一格,升级后不再返回旧口径的缓存结果。cal2 = 时刻串秒数进位 / 农历随时间算法 / 交节精确时刻 / 北京农历表;cal3 = 置闰按日期定冬至所在月;cal4 = 年柱 / 月柱 / 起运 / 节气按出生的绝对时刻比交节(真太阳时只改日柱时柱)、八字卦释配卦表;cal5 = 农历加「当日 0 点当令节气」字段(公元前 / 万年以后的金口诀月将按中气换将要用);cal6 = 年柱与本历年立春本身比(上半年都比,不只一、二月)、农历年号从正月起换(公元前 3200 年以前立春漂到二月底以后);cal7 = 「当日交气」「合朔时刻」按年月日数值认日(公元前与公元 1000 年以前此前查不到,交节当天的当令节气整天停在上一气);cal8 = 冬月里过了小寒月柱改丑月、节气按相邻三年节气表合起来查(公元 999–1581 年 12 月下旬的小寒、远古公元前次年 1 月的冬至此前漏掉);cal9 = 人元司令每段最后一天不再算给上一位(节后第 N 天按 0 起的天数比段长)、玉堂夜贵辛干改午、节气卯时校正秒数按 JD 差换算。cal10 = 交节比较口径缺省回到「真太阳时 / 平太阳时档拿换算后的时刻比交节」(年柱、月柱、节气、节后天数随视时),按绝对时刻比改为八字页「交节比较」的另一档。
	public static final String CALENDAR_CACHE_REV = "cal10";

	// 农历编算用的标准时区(北京时间);逐日农历一律查这份朔日表。
	private static final String NONGLI_TABLE_ZONE = "+08:00";

	private static boolean isNongliTableZone(String zone) {
		return zone != null && getLonFromZone(zone).equals(getLonFromZone(NONGLI_TABLE_ZONE));
	}

	// 逐日农历不落持久缓存:结果里节后天数 / 所在节 / 月柱依出生时刻而变,按日期一个键存不住;
	// 原先那层读键带「12:00:00」、写键不带,从来没命中过(已删,连同 HOROSA_NONGLI_DAY_PERSIST 开关)。
	// 整年朔日表(getNongliMonths)照旧持久化 —— 那才是值得存的重计算。

	private static Map<String, Object>[] getNongliMonths(String year, String zone, NongliBatchContext ctx){
		String key = buildMonthCacheKey(year, zone);
		if(ctx != null) {
			Map<String, Object>[] months = ctx.monthCache.get(key);
			if(months != null) {
				return months;
			}
		}

		Map<String, Object>[] localMonths = localMonthCache.get(key);
		if(localMonths != null) {
			if(ctx != null) {
				ctx.monthCache.put(key, localMonths);
			}
			return localMonths;
		}

		Map<String, Object> params = new HashMap<String, Object>();
		String lon = getLonFromZone(zone);
		params.put("year", year);
		params.put("zone", zone);
		params.put("lon", lon);
		params.put("lat", "0n00");
		Map<String, Object> yearmonth = AstroCacheHelper.getNongli(year, zone);
		if(yearmonth == null) {
			yearmonth = AstroHelper.getNongliMonth(params);
			yearmonth.put("date", year);
			yearmonth.put("zone", zone);
			AstroCacheHelper.saveNongli(yearmonth);			
		}else {
			Object monthslist = yearmonth.get("months");
			if(monthslist instanceof String) {
				List<Map> list = JsonUtility.decodeList((String)monthslist, Map.class);
				yearmonth.put("months", list);				
			}
		}

		Object monobj = yearmonth.get("months");
		List<Map> list = null;
		if(monobj instanceof String) {
			list = JsonUtility.decodeList((String)monobj, Map.class);
		}else {
			list = (List<Map>) monobj;
		}
		
		Map<String, Object>[] months = new Map[list.size()];
		list.toArray(months);
		localMonthCache.put(key, months);
		if(ctx != null) {
			ctx.monthCache.put(key, months);
		}

		return months;
	}

	private static Map<String, Object> getNongli(int orgad, String birth, String zone, String lon){
		return getNongli(orgad, birth, zone, lon, null, true);
	}

	private static Map<String, Object> getNongli(int orgad, String birth, String zone, String lon, NongliBatchContext ctx, boolean persistCache){
		int ad = orgad;
		if(birth.startsWith("-")) {
			ad = -1;
		}
		
		String date = birth;
			String[] parts = StringUtility.splitString(date, ' ');
			date = String.format("%s 12:00:00", parts[0]);
			// 批内复用按「完整出生时刻 + 时区」认(同一天不同时刻的节后天数 / 所在节可以不同;
			// 真太阳时与钟表时刻同一天两次查询此前会互相串用)
			String cacheKey = String.format("%s|%s|%d", birth, zone, ad);
			if(ctx != null) {
				Map<String, Object> daymap = ctx.dayCache.get(cacheKey);
				if(daymap != null) {
					return daymap;
				}
			}
			
			parts = StringUtility.splitString(date, '-');
			String year = parts[0];
		if(ad < 0 && !year.startsWith("-")) {
			year = "-" + year;
		}
		int nexty = ConvertUtility.getValueAsInt(year) + 1;
		int nextad = ad;
		if(nexty == 0) {
				nexty = 1;
				nextad = 1;
			}
			// 农历按国标口径以东经 120° 标准时(北京时间)编算:整年朔日表一律取东八区那份,再以出生地日期查表
			// (逐日查表只比日历日期,两边同一时区换算、时区相消)。东八区与原先逐字节相同;其他时区此前按当地时区求朔
			// 得「当地农历」,与八字主盘 / 紫微本地路径(查北京农历表)可差一天。
			Map<String, Object>[] months = getNongliMonths(year, NONGLI_TABLE_ZONE, ctx);
			Map<String, Object>[] nextmonths = getNongliMonths(nexty + "", NONGLI_TABLE_ZONE, ctx);
			return getNongli(ad, birth, zone, months, nextmonths, nextad, lon, ctx, persistCache);
		}
		
	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay){
		return getNongLi(orgad, birth, zone, lon, after23NewDay, false);
	}

	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay, boolean directTime){
		return getNongLi(orgad, birth, zone, lon, after23NewDay, directTime, null, true);
	}

	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay, boolean directTime, NongliBatchContext ctx, boolean persistCache){
		return getNongLi(orgad, birth, zone, lon, after23NewDay, directTime, ctx, persistCache, true);
	}

	// v3 第二开关 简便重载: 跨包(astrostudycn.BaZi) 调用入口, 不暴露内部 NongliBatchContext。
	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay, boolean directTime, boolean lateZiHourUseNextDay){
		return getNongLi(orgad, birth, zone, lon, after23NewDay, directTime, null, true, lateZiHourUseNextDay);
	}

	// 交节相关字段(节气年、月柱、所在节气、交节时刻、节后天数、节序)从按钟表时刻算的那份拷过来;节气年纳音随之重算
	public static void copyJieqiFields(NongLi to, NongLi from) {
		to.yearJieqi = from.yearJieqi;
		to.monthGanZi = from.monthGanZi;
		to.jieqi = from.jieqi;
		to.jieqiTime = from.jieqiTime;
		to.jieqiJdn = from.jieqiJdn;
		to.chef = from.chef;
		to.jiedelta = from.jiedelta;
		to.jieord = from.jieord;
		to.jieqiAtDayStart = from.jieqiAtDayStart;
		to.jieqiAtDayStartTime = from.jieqiAtDayStartTime;
		if(to.yearJieqi != null) {
			to.jieqiYearNaying = StemBranch.getNaYing(to.yearJieqi);
			to.jieqiYearNayingElement = StemBranch.getNaYingElement(to.yearJieqi).toString();
		}
	}

	// 按农历年月与所在节气序号定节气年(yearJieqi)与月柱(monthGanZi):节气月与农历月不同步时,按节换年 / 换月
	private static void deriveJieqiYearMonth(NongLi nongli) {
		int m = NongliMonth.get(nongli.month);
		int jiem = nongli.jieord / 2 + 1;
		if(jiem != nongli.monthInt) {
			if(m == 12 && jiem == 1) {
				m = 1;
				int org = StemBranch.JiaZiIndex.get(nongli.year);
				int idx = (org + 1) % 60;
				nongli.yearJieqi = StemBranch.JiaZi[idx];
			}else if(jiem < nongli.monthInt) {
				m -= 1;				
			}
			if(jiem == 12) {
				// 过了小寒即丑月。农历还在冬月(十一月)时节气年不变;农历已到新年(正月)而立春未到时节气年退回上一年。
				// (此前冬月里过了小寒这一支整个跳过,月柱停在子月,约一半年份的一月上旬中招)
				if(m != 11) {
					int org = StemBranch.JiaZiIndex.get(nongli.year);
					int idx = (org - 1 + 60) % 60;
					nongli.yearJieqi = StemBranch.JiaZi[idx];					
				}
				m = 12;
			}else if(jiem > nongli.monthInt) {
				m = jiem;
			}
		}
		nongli.monthGanZi = BaZiHelper.getMonthGanziStr(nongli.yearJieqi, m);
	}

	public static List<NongLi> getNongLiSeries(int orgad, List<String> births, String zone, String lon, boolean after23NewDay, boolean directTime){
		List<NongLi> list = new ArrayList<NongLi>(births.size());
		NongliBatchContext ctx = new NongliBatchContext();
		for(String birth : births) {
			list.add(getNongLi(orgad, birth, zone, lon, after23NewDay, directTime, ctx, false));
		}
		return list;
	}

	// v3 第二开关·晚子时·时柱起干: 注入 lateZiHourUseNextDay 透传到 BaZiHelper.getTimeGanziStr。
	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay, boolean directTime, NongliBatchContext ctx, boolean persistCache, boolean lateZiHourUseNextDay){
		return getNongLi(orgad, birth, zone, lon, after23NewDay, directTime, ctx, persistCache, lateZiHourUseNextDay, false);
	}

	// 交节比较口径(八字页「交节比较」;其余技法走上面几个重载 = 缺省真太阳时档):jieqiByClock = 按出生的绝对时刻(钟表)比交节
	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay, boolean directTime, boolean lateZiHourUseNextDay, boolean jieqiByClock){
		return getNongLi(orgad, birth, zone, lon, after23NewDay, directTime, null, true, lateZiHourUseNextDay, jieqiByClock);
	}

	public static NongLi getNongLi(int orgad, String birth, String zone, String lon, boolean after23NewDay, boolean directTime, NongliBatchContext ctx, boolean persistCache, boolean lateZiHourUseNextDay, boolean jieqiByClock){
		int ad = orgad;
		if(birth.startsWith("-")) {
			ad = -1;
		}
		
		String realBirth = birth;
		if(!directTime) {
			int timeOffset = RealSunTimeOffset.getOffsetByDate(birth, zone, lon);
			double offsetjdn = timeOffset/3600.0/24.0;
			RealDate realdate = JdnHelper.addOffset(birth, zone, offsetjdn);
				realBirth = realdate.realDate;
			}
			
			Map<String, Object> nonglimap = NongliHelper.getNongli(ad, realBirth, zone, lon, ctx, persistCache);
			NongLi nongli = new NongLi(nonglimap);
			nongli.birth = realBirth;
			nongli.jdn = DateTimeUtility.getDateNum(realBirth, zone);
		nongli.monthInt = NongliMonth.get(nongli.month);
		deriveJieqiYearMonth(nongli);
		// 交节比较口径:缺省(真太阳时档)整份按换算后的视时取 —— 传统排法,先校时再照排;
		// jieqiByClock(绝对时刻档)= 节气年、月柱、所在节气、「某节后第 N 天」按出生的钟表时刻取,真太阳时只改日柱、时柱与农历日期
		// (把交节看作与出生地无关的天文瞬间;两档只在离时区中央经线远、又恰在交节前后出生时不同)。
		if(jieqiByClock && !realBirth.equals(birth)) {
			NongLi clock = new NongLi(NongliHelper.getNongli(ad, birth, zone, lon, ctx, persistCache));
			clock.monthInt = NongliMonth.get(clock.month);
			deriveJieqiYearMonth(clock);
			copyJieqiFields(nongli, clock);
		}
		boolean after23H = DateTimeUtility.isAfter23Hour(realBirth);
		nongli.dayGanZi = BaZiHelper.getDayGanziStr(ad, realBirth, zone, after23H, after23NewDay);
		nongli.time = BaZiHelper.getTimeGanziStr(nongli.dayGanZi, realBirth, after23NewDay, lateZiHourUseNextDay);
		
		nongli.yearNaying = StemBranch.getNaYing(nongli.year);
		FiveElement fv = StemBranch.getNaYingElement(nongli.year);
		nongli.yearNayingElement = fv.toString();			

		nongli.jieqiYearNaying = StemBranch.getNaYing(nongli.yearJieqi);
		FiveElement fvjieqi = StemBranch.getNaYingElement(nongli.yearJieqi);
		nongli.jieqiYearNayingElement = fvjieqi.toString();			

		String[] parts = StringUtility.splitString(nongli.date, '-');
		String year = parts[0];
		String monthstr = parts[1];
		if(nongli.date.startsWith("-")) {
			year = "-" + year;
		}
		int y = ConvertUtility.getValueAsInt(year);
		int mon = ConvertUtility.getValueAsInt(monthstr);
		nongli.qimengYearGua = QiMengHelper.getGua(y);
		
		if(mon <= 2) {
			if(nongli.monthInt != 1) {
				if(nongli.year.equals(nongli.yearJieqi)) {
					y -= 1;
					if(y == 0) {
						y = -1;
					}
					nongli.qimengYearGua = QiMengHelper.getGua(y);					
				}
			}			
		}
		
			if(nongli.dayInt == 30) {
				RealDate nextRealdate = JdnHelper.addOffset(realBirth, zone, 1);
				NongLi nextnongli = getNongLi(orgad, nextRealdate.realDate, zone, lon, after23NewDay, directTime, ctx, persistCache);
				if(nextnongli.dayInt == 2) {
					nextnongli.dayInt = 1;
					nextnongli.day = "初一";
				nextnongli.dayGanZi = nongli.dayGanZi;
				nextnongli.birth = nongli.birth;
				nextnongli.time = nongli.time;
				nextnongli.date = nongli.date;
				// 交节相关字段(节气年、月柱、当日交气、当日 0 点当令节气、节后天数、司令、节序)都是这一天这一刻的,一并取当天那份
				// (此前只拷 jiedelta:次日若交节,当日交气 / 月柱会错成次日的;当日 0 点当令节气又是当天的,两者一拼按钟表时刻比就错一气)
				copyJieqiFields(nextnongli, nongli);
				
				return nextnongli;
			}
		}
		
		return nongli;
		}
		
		
			
	private static Map<String, Object> getNongli(int thisad, String birth, String zone, Map<String, Object>[] thisMonths, Map<String, Object>[] nextYearMonths, int nextad, String lon, NongliBatchContext ctx, boolean persistCache){
		Map<String, Object> res = new HashMap<String, Object>();
		int ad = thisad;
		if(birth.startsWith("-")) {
			ad = -1;
		}
		
		res.put("zone", zone);
		res.put("ad", ad);
		double birthjdn = DateTimeUtility.getDateNum(birth, zone);
		res.put("jdn", birthjdn);
		res.put("dayOfWeek", DateTimeUtility.getDayOfWeek(birthjdn));
		
		String[] birthparts = StringUtility.splitString(birth, ' ');
		String date = birthparts[0];
		if(ad < 0 && !date.startsWith("-")) {
			date = '-' + date;
		}
		res.put("date", date);
		String[] dtparts = StringUtility.splitString(date, '-');
		String yearStr = dtparts[0];
		if(date.startsWith("-")) {
			yearStr = "-" + yearStr;
		}
		double dateNum = DateTimeUtility.getDateNum(date+" 00:00:00", zone);

		Map<String, Object>[] months = thisMonths;
		double delta = 0;
		int idx = 0;
		while(true) {
			for(int i=0; i<months.length; i++) {
				Map<String, Object> map = months[i];
				int dtAd = ConvertUtility.getValueAsInt(map.get("ad"), 1);
				String dt = (String) map.get("date");
				if(dtAd < 0 && !dt.startsWith("-")) {
					dt = "-" + dt;
				}
				double dtNum = DateTimeUtility.getDateNum(dt+" 00:00:00", zone);
				delta = dateNum - dtNum;
				idx = i;				
				if(delta < 30) {
					if(delta >= 28 && i < months.length - 1) {
						int k = i + 1;
						map = months[k];
						dt = (String) map.get("date");
						dtAd = ConvertUtility.getValueAsInt(map.get("ad"), 1);
						if(dtAd < 0 && !dt.startsWith("-")) {
							dt = "-" + dt;
						}
						if(isNongliTableZone(zone)) {
							// 东八区:原逻辑(下月朔的时刻比当地零点,等价于「下月初一的日期 = 出生日期」),逐字节不变
							dtNum = ConvertUtility.getValueAsDouble(map.get("jdn"));
						}else {
							// 其他时区:朔日表按北京时间编算,只比日历日期(下月初一的北京日期 = 出生地日期);
							// 拿朔的时刻比当地零点会随时差错位(纽约零点比北京朔早约 13 小时,除夕会被判成正月初一)
							dtNum = DateTimeUtility.getDateNum(dt+" 00:00:00", zone);
						}
						delta = dateNum - dtNum;
						if(Math.abs(delta) < 1) {
							idx = k;
						}
					}
					break;
				}
			}
			if(idx < months.length && delta < 30) {
				break;
			}
			
			ad = nextad;
			months = nextYearMonths;
			idx = 0;
		}

		Map<String, Object> map = months[idx];

		res.put("year", map.get("year"));	
		res.put("month", map.get("name"));
		res.put("leap", map.get("leap"));
		
		String firstDt = (String)map.get("date");
		if(delta < 0) {
			ad = ConvertUtility.getValueAsInt(map.get("ad"), 1);
			if(ad < 0 && !firstDt.startsWith("-")) {
				firstDt = '-' + firstDt;
			}
			double firstJdn = DateTimeUtility.getDateNum(firstDt+" 00:00:00", zone);
			delta = dateNum - firstJdn;
		}
		delta = delta + 0.5;
		int dayInt = ConvertUtility.getValueAsInt(delta);
		if(dayInt < 30 && dayInt >=0) {
			dayInt += 1;
		}else if(dayInt < 0) {
			int n = NongliMonth.get(map.get("name"));
			n = (n + 10) % 12;
			String nstr = monthMap.get(n);
			res.put("month", nstr);
			}
			String nongliday = dayMap.get(dayInt);
			res.put("day", nongliday);
			res.put("dayInt", dayInt);

		if(civilDayKey(firstDt, ConvertUtility.getValueAsInt(map.get("ad"), 1) < 0).equals(civilDayKey(date, false))) {
			// 朔的时刻取自北京时间编算的朔日表;出生地不在东八区时标明是北京时间(当地同一日期可能尚未到朔)。
			Object moonTime = map.get("time");
			if(moonTime != null && !isNongliTableZone(zone)) {
				moonTime = moonTime + "（北京时间）";
			}
			res.put("moonTime", moonTime);
			res.put("moonJdn", map.get("jdn"));
		}
		
			// 节气按日期本身所在的年取(年份串已带公元前负号):ad 在上面可能被所查农历月的纪元覆盖,
			// 公元前 1 年 / 公元 1 年交界上两者可以不同,不能拿它决定节气年
			int dateAd = date.startsWith("-") ? -1 : 1;
			JieqiYearData jieqiYearData = getJieqiSpan(yearStr, zone, dateAd, lon, ctx);
			Map<String, Object> jieqi = jieqiYearData.byDate.get(civilDayKey(date, false));
			if(jieqi != null) {
				res.put("jieqi", jieqi.get("jieqi"));
				res.put("jieqiTime", jieqi.get("time"));
				res.put("jieqiJdn", jieqi.get("jdn"));
			}
			// 当日 0 点(当地)正当令的节气(含中气);只看日期,与出生时刻无关(本结果按日期缓存)
			Map<String, Object> dayStartJieqi = getJieqiInEffect(yearStr, zone, dateAd, lon, dateNum, ctx);
			if(dayStartJieqi != null) {
				res.put("jieqiAtDayStart", dayStartJieqi.get("jieqi"));
				res.put("jieqiAtDayStartTime", dayStartJieqi.get("time"));
			}
			
			Map<String, Object> monthjie = getMonthJie(yearStr, zone, dateAd, lon, birthjdn, ctx);
			double jiejdn = (double) monthjie.get("jdn");
			String jiestr = (String) monthjie.get("jieqi");
			int jieord = (int) monthjie.get("ord");
		int deltadays = ConvertUtility.getValueAsInt(birthjdn - jiejdn);
		String gan = chefGan(jiestr, deltadays);
		if(gan == null) {
			QueueLog.warn(AppLoggers.ErrorLogger, "no jieqi chef config for jieqi:{}, birth:{}, zone:{}", jiestr, birth, zone);
			gan = "甲";
		}
		FiveElement elem = StemBranch.StemFiveElemMap.get(gan);
		String jieDelta = String.format("%s后第%d天", jiestr, deltadays+1);
		String chefstr = String.format("%s%s用事", gan, elem.toString());
			res.put("chef", chefstr);
			res.put("jiedelta", jieDelta);
			res.put("jieord", jieord);

			if(ctx != null) {
				ctx.dayCache.put(String.format("%s|%s|%d", birth, zone, thisad), res);
			}
			
			return res;
		}
	
	public static void fillNongli(Map<String, Object> res, Map<String, Object> params, int ad) {
		String lon = (String) params.get("lon");
		String zone = (String) params.get("zone");
		String date = (String) params.get("date");
		String time = (String) params.get("time");
		if(time.length() < 19) {
			time = time + ":00";
		}
		String birth = String.format("%s %s", date.replace('/', '-'), time) ;

		NongLi nl = NongLi.emptyNongLi();
		try {
			nl = NongliHelper.getNongLi(ad, birth, zone, lon, ConvertUtility.getValueAsInt(params.get("after23NewDay"), 1) == 1);
		}catch(Exception e) {
			QueueLog.error(AppLoggers.ErrorLogger, e);
		}
		if(res.containsKey("chart")) {
			Map<String, Object> chart = (Map<String, Object>) res.get("chart");
			chart.put("nongli", nl.toMap());
		}else {
			res.put("nongli", nl.toMap());					
		}
	}
	
	
	public static void main(String[] args) {
		String date = "2012-06-18";
		date = "1985-02-13 22:38:00";
//		date = "0001-01-01";
//		date = "1500-02-29";
//		date = "1976-07-06";
//		date = "1995-09-26";
//		date = "1974-12-20";
		date = "1975-09-05 04:34:21";
		date = "1985-03-20 04:34:21";
		date = "1500-02-20 12:34:21";
		date = "1984-11-25 06:34:21";
		date = "2020-11-07 12:00:00";
		date = "2022-12-23 12:00:00";
		date = "-5079-12-23 12:00:00";
		date = "2023-06-02 13:02:03";

		String zone = "+08:00";
		String lon = "118e32";
		String lat = "36n37";
		lon = "119e18";
		lat = "26n05";
		
		int ad = 1;
		if(date.startsWith("-")) {
			ad = -1;
		}
		
		NongLi res = getNongLi(ad, date, zone, lon, false);
		String json = JsonUtility.encodePretty(res);
		System.out.println(json);
		
//		String lonstr = convertZoneToLon("-04:30");
//		System.out.println(lonstr);
	}
	
}
