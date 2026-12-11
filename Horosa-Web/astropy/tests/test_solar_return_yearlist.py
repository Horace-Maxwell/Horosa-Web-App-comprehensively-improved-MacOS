"""太阳返照年表(不带 datetime 的列表模式):每个太阳年恰好一次返照,与单盘模式逐条同一时刻。
此前按「第 i 年元旦 00:00」往后找:元旦前后一天出生的人,当年返照落在上一年 12 月 31 日时被跳过、
下一年的返照列两次(每四年一次;两条只差几秒,因为年表另用一个收敛不彻底的求根)。"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from flatlib import const  # noqa: E402
from flatlib.datetime import Datetime  # noqa: E402
from astrostudy.perchart import PerChart  # noqa: E402
from astrostudy.perpredict import PerPredict  # noqa: E402

BIRTHS = [
    ('1985/01/01', '00:30:00', '+08:00', '39n54', '116e23', 0),   # 元旦凌晨:返照每四年落到上一年 12-31
    ('1972/12/31', '23:50:00', '-05:00', '40n43', '74w00', 0),    # 除夕深夜:返照常跨进次年元旦
    ('1990/06/15', '12:00:00', '+08:00', '31n14', '121e28', 0),
    ('1990/06/15', '12:00:00', '+08:00', '31n14', '121e28', 1),   # 恒星黄道:恒星年更长
    ('-0100/03/10', '12:00:00', '+02:00', '31n12', '29e55', 0),   # 公元前:不经民用历
]


def _data(b):
    d, t, z, lat, lon, zod = b
    return {"date": d, "time": t, "zone": z, "lat": lat, "lon": lon, "hsys": 0, "zodiacal": zod,
            "tradition": False, "predictive": False}


def _jd(datestr, zone):
    ymd, hms = datestr.split(' ')
    neg = ymd.startswith('-')
    y, m, d = ymd.lstrip('-').split('-')
    return Datetime(f"{'-' if neg else ''}{y}/{m}/{d}", hms, zone).jd


def test_one_return_per_solar_year():
    for b in BIRTHS:
        data = _data(b)
        pc = PerChart(dict(data))
        rows = PerPredict(pc).getSolarReturn(dict(data))
        assert len(rows) == 89, b
        jds = [_jd(r['date'], data['zone']) for r in rows]
        year = 365.2564 if b[5] else 365.2422
        first = jds[0] - pc.chart.date.jd
        assert abs(first - year) < 1.0, (b, first)
        for a, c in zip(jds, jds[1:]):
            assert abs((c - a) - year) < 1.0, (b, c - a)
        for r in rows:
            sun = next(o for o in r['chart']['objects'] if o.id == const.SUN)
            assert abs(((sun.lon - pc.chart.getObject(const.SUN).lon) + 180) % 360 - 180) < 1e-5, (b, r['date'])


def test_yearlist_matches_single_chart_mode():
    for b in BIRTHS[:3]:
        data = _data(b)
        pred = PerPredict(PerChart(dict(data)))
        rows = pred.getSolarReturn(dict(data))
        by = int(b[0][:4])
        mmdd = b[0][5:].replace('/', '-')
        for k in range(1, 13):
            single = pred.getSolarReturnByDate(dict(data), f'{by + k}-{mmdd} {b[1][:5]}')
            # 求根种子不同(年表从本命时刻 + k 年、单盘从生日前两天),收敛残差约 0.4 秒,显示串取整秒后可差 1 秒
            dsec = abs(_jd(rows[k - 1]['date'], data['zone']) - _jd(single['date'], data['zone'])) * 86400
            assert dsec <= 1.5, (b, k, rows[k - 1]['date'], single['date'])
