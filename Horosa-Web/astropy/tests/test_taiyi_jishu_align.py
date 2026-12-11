# 太乙年 / 月 / 日计积数与历上之柱同一交界;计神「岁月日时四计皆同」由入局积数推。
# 依据:《太乙统宗宝鉴》卷一 —— 积年「以纪法六十去之,命起甲子筭外,即得太岁所在辰次」;
#   月计「置天正十一月气应积月,加所求月」(按节气月);日计「置气积日,加所求日」、
#   天正冬至积日「命以纪法,即得天正冬至积日之辰」;计神「置所求入局积数,以计神周法十二去之,
#   命起寅逆行十二辰次……岁月日时四计皆同,惟时计夏至后用阴局,计神命起申」。
#   《太乙金镜式经》卷一 月计「若有闰月,只以逐月节气时刻为正」。
# 独立期望:《太乙局》书中年 / 月 / 日 / 时四计实例(积数、局、天目、计神、始击、主客算都是原文给的)。
# 前后端同一套积数:对拍夹具由本文件生成,前端 taiyiJishuParity 读同一份(两边任何一边改积数都红)。
import datetime
import json
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import websrv.webtaiyisrv  # noqa: E402,F401  (把随包 kintaiyi 放上 sys.path)
from kintaiyi import config  # noqa: E402
from kintaiyi.kintaiyi import Taiyi  # noqa: E402

FIXTURE = os.path.join(os.path.dirname(__file__), "..", "..", "astrostudyui", "src", "components", "taiyi",
                       "__tests__", "taiyiJishuParity.fixture.json")

DZ = "子丑寅卯辰巳午未申酉戌亥"
JZ = [("甲乙丙丁戊己庚辛壬癸"[i % 10] + DZ[i % 12]) for i in range(60)]


def ni_from(start):
    i = DZ.index(start)
    return [DZ[(i - k) % 12] for k in range(12)]


# 《太乙局》实例:(名, 公历, 时, 计式, 局, 天目, 计神, 始击, 主算, 客算)
BOOK = [
    ("天启四年甲子 岁计", (1624, 6, 1), 12, 0, 13, "巽", "寅", "辰", 18, 19),
    ("天启四年正月丙寅 月计", (1624, 3, 4), 12, 1, 3, "戌", "子", "亥", 1, 40),
    ("天启三年十一月初八甲子日 日计", (1623, 12, 29), 12, 2, 37, "申", "寅", "坤", 1, 7),
    ("同日甲子时 时计", (1623, 12, 29), 0, 3, 1, "申", "寅", "坤", 7, 13),
]


def test_book_examples():
    for name, (y, m, d), h, st, kook, wc, jg, sf, home, away in BOOK:
        tns = (0, 1, 2, 3) if st in (1, 2) else ((0, 1, 3) if st == 0 else (0, 3))
        for tn in tns:
            t = Taiyi(y, m, d, h, 0)
            got = (t.kook(st, tn)["數"], t.skyeyes(st, tn), t.jigod(st), t.sf(st, tn), t.home_cal(st, tn), t.away_cal(st, tn))
            assert got == (kook, wc, jg, sf, home, away), (name, tn, got)


def test_book_accnum():
    # 岁计积年 10155541;月计积月 121866483(1015 5540 × 12 再加十一、十二、正月三数);日计积日 438301(太乙局截法)
    assert Taiyi(1624, 6, 1, 12, 0).accnum(0, 0) == 10155541
    assert Taiyi(1624, 3, 4, 12, 0).accnum(1, 0) == 121866483
    assert Taiyi(1623, 12, 29, 12, 0).accnum(2, 3) == 438301


def boundary_dates():
    """立春 / 正月初一 / 节气换月 / 闰月 / 子时换日 前后,外加随机日子。"""
    out = []
    for y in (1903, 1966, 1985, 2004, 2020, 2023, 2025, 2026, 2033):
        for md in ((1, 20), (1, 28), (2, 1), (2, 3), (2, 5), (2, 8), (2, 14), (2, 20), (3, 4), (3, 7),
                   (5, 20), (6, 8), (7, 26), (8, 10), (12, 6), (12, 8), (12, 22)):
            out.append((y, md[0], md[1], 12, 0))
    out += [(2023, 3, 25, 12, 0), (2023, 4, 10, 12, 0), (2020, 5, 30, 12, 0), (2025, 7, 30, 12, 0)]  # 闰二月 / 闰四月 / 闰六月
    out += [(2026, 3, 1, 23, 30), (2026, 3, 1, 0, 30), (1999, 12, 31, 23, 15)]
    rnd = random.Random(11)
    for _ in range(80):
        d = datetime.date(1100, 1, 1) + datetime.timedelta(days=rnd.randint(0, 340000))
        out.append((d.year, d.month, d.day, rnd.choice((0, 7, 12, 23)), 20))
    return out


def test_accnum_follows_pillar():
    # 年 / 月 / 日计积数 - 1 与年柱 / 月柱 / 日柱同地支(太岁、计神只看地支)
    for (y, m, d, h, mi) in boundary_dates():
        t = Taiyi(y, m, d, h, mi)
        gz = config.gangzhi(y, m, d, h, mi)
        for st in (0, 1, 2):
            for tn in range(4):
                a = t.accnum(st, tn)
                assert (a - 1 - JZ.index(gz[st])) % 12 == 0, ((y, m, d, h, mi), st, tn, a, gz[st])


def test_jishen_from_accnum_all_styles():
    # 统宗「四计皆同」:计神 = 入局积数除十二,命起寅逆行;时计阴局命起申
    for (y, m, d, h, mi) in boundary_dates()[::3]:
        t = Taiyi(y, m, d, h, mi)
        for st in (0, 1, 2, 3):
            for tn in range(4):
                a = t.accnum(st, tn)
                start = "申" if (st == 3 and t.kook(st, tn)["文"][0] == "陰") else "寅"
                assert t.jigod(st) == ni_from(start)[(a - 1) % 12], ((y, m, d, h, mi), st, tn)


def test_day_count_continuous_and_schools_agree():
    # 日计积日逐日加一;四家同局(统宗 / 淘金歌取金镜之数,太乙局以书中实例为锚,与金镜同余三百六十)
    base = datetime.date(2025, 12, 1)
    prev = None
    for k in range(70):
        d = base + datetime.timedelta(days=k)
        t = Taiyi(d.year, d.month, d.day, 12, 0)
        acc = [t.accnum(2, tn) for tn in range(4)]
        assert len({a % 360 for a in acc}) == 1, (d, acc)
        if prev is not None:
            assert acc[0] - prev == 1, d
        prev = acc[0]


def test_month_count_ignores_leap_month():
    # 闰月不另计:按节气月,闰二月里的日子与前后同一节气月同一积月
    a = Taiyi(2023, 3, 10, 12, 0).accnum(1, 0)    # 惊蛰后(卯月)、农历二月
    b = Taiyi(2023, 3, 25, 12, 0).accnum(1, 0)    # 惊蛰后(卯月)、农历闰二月
    c = Taiyi(2023, 4, 10, 12, 0).accnum(1, 0)    # 清明后(辰月)、农历闰二月
    assert a == b and c == a + 1


def test_year_count_switches_at_lichun():
    # 2026 立春在 2 月 4 日,正月初一在 2 月 17 日:两者之间按丙午年起积年(太岁午)
    before = Taiyi(2026, 2, 3, 12, 0)
    after = Taiyi(2026, 2, 10, 12, 0)
    assert after.accnum(0, 0) == before.accnum(0, 0) + 1
    assert after.taishui(0) == "午" and after.jigod(0) == ni_from("寅")[(after.accnum(0, 0) - 1) % 12]


def test_month_pillar_before_1900_turns_at_jie_moment():
    # 1900 年以前月柱也按交节时刻换(太阳视黄经;独立期望 = Swiss Ephemeris 求得的北京时间交节):
    # 1470-09-29 寒露约 21:55(儒略历),1850-10-08 寒露约 23:38。旧版这里按农历月取,与年柱、节气口径都不合
    assert config.gangzhi(1470, 9, 29, 21, 40)[1][1] == "酉"
    assert config.gangzhi(1470, 9, 29, 22, 10)[1][1] == "戌"
    assert config.gangzhi(1850, 10, 8, 12, 0)[1][1] == "酉"
    assert config.gangzhi(1850, 10, 8, 23, 50)[1][1] == "戌"
    # 月计积月随之(积月 − 1 ≡ 月建,寅起)
    for args in [(1470, 9, 29, 21, 40), (1470, 9, 29, 22, 10), (1741, 9, 8, 12, 0)]:
        t = Taiyi(*args)
        assert (t.accnum(1, 0) - 1 - JZ.index(t._get_gangzhi()[1])) % 12 == 0, args


def test_month_pillar_when_jie_just_after_midnight():
    # 交节刚过午夜(1917-12-08 00:00:59 大雪、1927-09-09 00:05 白露):前一天整天仍属上一月(日级月柱曾整天算进新月)
    assert config.gangzhi(1917, 12, 7, 12, 0)[1] == "辛亥"
    assert config.gangzhi(1917, 12, 8, 0, 0)[1] == "辛亥"
    assert config.gangzhi(1917, 12, 8, 12, 0)[1] == "壬子"
    assert config.gangzhi(1927, 9, 8, 12, 0)[1] == "戊申"
    t = Taiyi(1917, 12, 7, 12, 0)
    assert (t.accnum(1, 0) - 1 - JZ.index("辛亥")) % 12 == 0


def test_taiyi_year_has_no_year_zero():
    # 公元 1 年立春前属公元前 1 年(年柱庚申),立春后才是 1 年
    assert Taiyi(1, 1, 10, 12, 0)._taiyi_year() == -1
    assert Taiyi(1, 3, 10, 12, 0)._taiyi_year() == 1


def test_yangjiu_baliu_use_taiyi_year():
    # 阳九 / 百六与五福、大游、小游同用太乙年(立春换年):2026-02-10 已过立春、未到春节
    t = Taiyi(2026, 2, 10, 12, 0)
    assert t._taiyi_year() == 2026
    life = t.taiyi_life("男")
    assert life["陽九"] == config.yangjiu(2026, 6, 1, 2026) == "午"
    assert life["百六"] == config.baliu(2026, 6, 1, 2026) == "未"


def test_year_chin_switches_at_lichun():
    # 太岁禽星「西元年加十五、除二十八」随太乙年在立春换年(此前比较写错,实际按正月初一换)
    su = dict(zip(range(1, 29), config.su))
    assert Taiyi(2026, 2, 10, 12, 0).year_chin() == su[(2026 + 15) % 28 or 28]
    assert Taiyi(2026, 2, 3, 12, 0).year_chin() == su[(2025 + 15) % 28 or 28]
    assert Taiyi(2026, 6, 1, 12, 0).year_chin() == su[(2026 + 15) % 28 or 28]


def test_year_bound_lunar_restores_lunar_year():
    # 年月计交界 = 按农历(year_bound=lunar,原引擎取法):年计按农历年(正月初一换年)、月计按农历年 + 农历月,
    # 五福 / 游神 / 阳九 / 百六 / 太岁禽星同用农历年。2026-02-10 已过立春、未到春节:农历仍是乙巳年腊月
    su = dict(zip(range(1, 29), config.su))
    t = Taiyi(2026, 2, 10, 12, 0, year_bound="lunar")
    assert t.accnum(0, 0) == 10153917 + 2025
    assert t.accnum(1, 0) == (10153917 + 2025 - 1) * 12 + 2 + 12
    assert t._taiyi_year() == 2025
    assert t.year_chin() == su[(2025 + 15) % 28 or 28]
    life = t.taiyi_life("男")
    assert life["陽九"] == config.yangjiu(2026, 6, 1, 2025)
    # 春节之后两档相同;缺省档不受影响
    assert Taiyi(2026, 3, 1, 12, 0, year_bound="lunar").accnum(0, 0) == Taiyi(2026, 3, 1, 12, 0).accnum(0, 0)
    assert Taiyi(2026, 2, 10, 12, 0).accnum(0, 0) == 10153917 + 2026


def test_day_const_literal_restores_school_constants():
    # 日计积日 = 各派原常数(day_const=literal):统宗 708011105、金镜 708010920、淘金歌 697857188 照字面加日数;
    # 太乙局两档同锚。与缺省档:金镜逐日相同,统宗差 185 日,淘金歌差 −10153732 日
    a = Taiyi(2026, 5, 20, 12, 0, day_const="literal")
    b = Taiyi(2026, 5, 20, 12, 0)
    assert a.accnum(2, 0) - b.accnum(2, 0) == 185
    assert a.accnum(2, 1) == b.accnum(2, 1)
    assert a.accnum(2, 2) - b.accnum(2, 2) == 697857188 - 708010920
    assert a.accnum(2, 3) == b.accnum(2, 3)
    # 时计 / 年计不受影响
    assert a.accnum(3, 0) == b.accnum(3, 0) and a.accnum(0, 0) == b.accnum(0, 0)


def test_day_const_literal_keeps_taiyiju_on_day_pillar_after_23():
    # 太乙局两档同锚 —— 「23 点算第二天」时 23:00–24:00 日柱已进位,太乙局仍须随日柱进一日(两档同局);
    # 另三家照字面不对日辰(金镜此刻比同步档少一日)
    import kintaiyi.jieqi as J
    prev = dict(J._TLS.__dict__)   # 线程局部开关:测完原样还回,不污染同线程后面的用例
    J.set_after23_new_day(1)
    J.set_hour_gan_use_next_day(1)
    try:
        a = Taiyi(2026, 5, 20, 23, 30, day_const="literal")
        b = Taiyi(2026, 5, 20, 23, 30)
        assert a.accnum(2, 3) == b.accnum(2, 3)
        assert a.kook(2, 3)["文"] == b.kook(2, 3)["文"]
        assert b.accnum(2, 1) - a.accnum(2, 1) == 1
    finally:
        J._TLS.__dict__.clear()
        J._TLS.__dict__.update(prev)


def parity_rows():
    rows = []
    for (y, m, d, h, mi) in boundary_dates():   # 含 1900 年以前、闰月、23 点
        t = Taiyi(y, m, d, h, mi)
        rec = {"date": "%04d-%02d-%02d" % (y, m, d), "time": "%02d:%02d:00" % (h, mi), "acc": {}}
        for st in (0, 1, 2):
            rec["acc"][str(st)] = [t.accnum(st, tn) for tn in range(4)]
        # 两个取法开关的非缺省档:年月计交界 = 按农历(年 / 月计)、日计积日 = 各派原常数(日计)
        tl = Taiyi(y, m, d, h, mi, year_bound="lunar")
        rec["accLunar"] = {str(st): [tl.accnum(st, tn) for tn in range(4)] for st in (0, 1)}
        tc = Taiyi(y, m, d, h, mi, day_const="literal")
        rec["accLiteral"] = {"2": [tc.accnum(2, tn) for tn in range(4)]}
        rows.append(rec)
    return rows


def test_parity_fixture_in_sync():
    # 夹具 = 本积数的输出;积数一改夹具即过期,须用 UPDATE_TAIYI_JISHU_FIXTURE=1 重生成,前端同一份夹具随之要求 JS 同改
    rows = parity_rows()
    if os.environ.get("UPDATE_TAIYI_JISHU_FIXTURE") == "1":
        with open(FIXTURE, "w", encoding="utf-8") as f:   # 一例一行,改积数时 diff 可读
            f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n")
    with open(FIXTURE, encoding="utf-8") as f:
        assert json.load(f) == rows
