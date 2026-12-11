"""一组口径回归(每条在旧代码上都是红的):

- 恒星黄道选非缺省岁差时,盘外求根(太阳 / 月亮返照、太阳弧次限日、小限返照)要套本盘岁差,不能落回缺省 Lahiri;
- 调波 / 龙头整宫 / 十二分 / 十三分盘宫头改成整宫后,归宫也按整宫判(不套象限制 5° 前移);
- 返照年表:元旦前后出生的人每行一次返照、不漏不重;月返取该年首个;
- 产前朔望在恒星盘里给恒星黄经;
- 最近一次日出 / 日没取 jd 之前最后一次(不是 jd−1 起的第一次);印占「日出」取出生民用日的日出;
- 节气卯时校正的秒数 = JD 差 × 86400。
"""
import pytest

from flatlib import const
from flatlib.chart import Chart
from flatlib.datetime import Datetime
from flatlib.ephem import eph
from flatlib.geopos import GeoPos
from astrostudy.perchart import PerChart

BASE = {'date': '1990/05/18', 'time': '10:00:00', 'zone': '+08:00', 'lat': '31n38', 'lon': '118e27', 'hsys': 0}
AYANS = ('fagan_bradley', 'raman')


def _obj(chart_dict, oid):
    return [o for o in chart_dict['chart']['objects'] if o.id == oid][0].lon


def _diff(a, b):
    return abs(((a - b + 180.0) % 360.0) - 180.0)


@pytest.mark.parametrize('ayan', AYANS)
def test_sidereal_returns_use_chart_ayanamsa(ayan):
    pc = PerChart(dict(BASE, zodiacal=1, siderealAyanamsa=ayan))
    pr = pc.getPredict()
    params = dict(BASE, zodiacal=1)
    sr = pr.getSolarReturnByDate(dict(params), '2020/05/18 10:00:00')
    assert _diff(_obj(sr, const.SUN), pc.chart.getObject(const.SUN).lon) < 1e-3
    lr = pr.getLunarReturn(dict(params), '2020/06/01 00:00:00', GeoPos(BASE['lat'], BASE['lon']))
    assert _diff(_obj(lr, const.MOON), pc.chart.getObject(const.MOON).lon) < 1e-3


@pytest.mark.parametrize('ayan', AYANS)
def test_sidereal_solar_arc_same_ayanamsa(ayan):
    pc = PerChart(dict(BASE, hsys=1, zodiacal=1, siderealAyanamsa=ayan))
    res = pc.getPredict().getSolarArcByDate('2020/05/18 10:00', 1, False)
    natal = pc.chart
    arc = (_obj(res, const.SUN) - natal.getObject(const.SUN).lon) % 360
    target = Datetime('2020/05/18', '10:00', '+08:00')
    jd2 = natal.date.jd + (target.jd - natal.date.jd) / 365.2421904
    day = Chart(Datetime.fromJD(jd2, natal.date.utcoffset), natal.pos, natal.zodiacal, sidereal_mode=pc.siderealMode)
    assert abs(arc - (day.getObject(const.SUN).lon - natal.getObject(const.SUN).lon) % 360) < 1e-4


def test_return_timeline_new_year_birth_one_return_per_row():
    from astrostudy.astroextra_parts.progressions import build_return_timeline
    data = {'date': '1990/01/01', 'time': '02:00:00', 'zone': '+08:00', 'lat': '39n54', 'lon': '116e23', 'startYear': 2020, 'count': 10}
    rows = build_return_timeline(data)['rows']
    sr = [r['solarReturn']['date'] for r in rows]
    assert len(set(sr)) == len(sr)
    for r in rows:
        y, m, d = (int(x) for x in r['solarReturn']['date'].replace('-', '/').split('/'))
        # 这一年生日那次:落在该年元旦 ± 1 天内(本命 1-1 02:00,返照在 12-31 / 1-1)
        assert (y == r['year'] and m == 1 and d == 1) or (y == r['year'] - 1 and m == 12 and d == 31), r
        ly = int(r['lunarReturn']['date'].replace('-', '/').split('/')[0])
        assert ly == r['year'], r


def test_prenatal_syzygy_follows_sidereal_chart():
    from astrostudy.astroextra_parts.progressions import compute_prenatal_syzygy
    trop = compute_prenatal_syzygy(dict(BASE))
    sid_data = dict(BASE, zodiacal=1, siderealAyanamsa='lahiri')
    sid = compute_prenatal_syzygy(sid_data)
    syz_chart = Chart(Datetime.fromJD(sid['jd'], '+08:00'), GeoPos(BASE['lat'], BASE['lon']), const.SIDEREAL,
                      sidereal_mode=PerChart(sid_data).siderealMode)
    assert _diff(sid['sunLon'], syz_chart.getObject(const.SUN).lon) < 1e-3
    assert _diff(sid['hylegDegree'], trop['hylegDegree']) > 20       # 差一个岁差(1990 年约 23.7°)


def test_last_sunrise_is_the_latest_before_jd():
    # 赫尔辛基 1990-03-20:当日日出 06:22:47(东二区),前一日 06:25:50 —— 06:24 时最近一次是当日那次
    lat, lon = GeoPos('60n10', '24e56').lat, GeoPos('60n10', '24e56').lon
    for t in ('06:23:30', '06:24:30', '12:00:00'):
        jd = Datetime('1990/03/20', t, '+02:00').jd
        sr = eph.lastSunrise(jd, lat, lon)
        assert sr <= jd and Datetime.fromJD(sr, '+02:00').date.toList()[-2:] == [3, 20], t
    ss_jd = Datetime('1990/03/20', '23:00:00', '+02:00').jd
    ss = eph.lastSunset(ss_jd, lat, lon)
    assert ss <= ss_jd and Datetime.fromJD(ss, '+02:00').date.toList()[-2:] == [3, 20]
    # 秋季日出逐日推后:北京 2024-10-15 日出 06:24:33、前一日 06:23:30;06:24:02 出生时「jd-1 起第一次」窗里一次也没有,
    # 旧实现返回当天 06:24:33(晚于出生);应为前一日那次
    bj_lat, bj_lon = GeoPos('39n54', '116e24').lat, GeoPos('39n54', '116e24').lon
    jd = Datetime('2024/10/15', '06:24:02', '+08:00').jd
    sr = eph.lastSunrise(jd, bj_lat, bj_lon)
    assert sr <= jd and Datetime.fromJD(sr, '+08:00').date.toList()[-2:] == [10, 14]


def test_india_sunrise_is_birth_civil_day():
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    seen = set()
    for t in ('05:00:00', '12:00:00', '21:00:00'):
        k = IndiaChartKernel({'date': '1990/03/20', 'time': t, 'zone': '+02:00', 'lat': '60n10', 'lon': '24e56', 'hsys': 0, 'zodiacal': 1})
        seen.add(k.getSunRiseTime()['timeStr'])
        seen.add(k.getRiseSetTimes()['sunrise'])
    assert len(seen) == 1, seen


def test_birth_jieqi_offset_seconds_equal_jd_delta():
    from astrostudy.jieqi.BirthJieQi import BirthJieQi
    probe = BirthJieQi.__new__(BirthJieQi)
    probe.zone = '+08:00'
    for jd in (-0.05737268505617976, 0.0123, 0.0):
        assert probe.jdToSecond(jd) == round(jd * 86400)


def test_release_context_syzygy_candidate_is_sidereal(monkeypatch):
    # 主限法「释放」框架选命主星时,产前朔望与日 / 月 / 福点 / 上升同在本盘(恒星)黄道上比
    from astrostudy import pd_release
    from astrostudy.astroextra_parts.progressions import compute_prenatal_syzygy
    seen = {}
    real = pd_release.select_hyleg

    def spy(cand, cusps, diurnal):
        seen.update(cand)
        return real(cand, cusps, diurnal)

    monkeypatch.setattr(pd_release, 'select_hyleg', spy)
    sid_data = dict(BASE, zodiacal=1, siderealAyanamsa='lahiri')
    pc = PerChart(sid_data)
    pc.getPredict()._pdReleaseContext()
    want = compute_prenatal_syzygy(dict(sid_data))['hylegDegree']
    assert 'Syzygy' in seen
    assert _diff(seen['Syzygy'], want) < 1e-6
