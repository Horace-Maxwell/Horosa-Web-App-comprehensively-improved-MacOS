# -*- coding: utf-8 -*-
"""/chart 结果自带五要点盘主 chart.almutenFiguris(显赫页签「盘主有力」读它),
与择日扫描显赫计分用的 election_scan_ext._almuten_winner 同时刻、同界系 / 三分集 / 三分计分口径逐分相同。"""
import json

import cherrypy
import pytest
import swisseph as swe

from websrv import webchartsrv as w
from astrostudy import election_scan as es
from astrostudy import election_scan_ext as ext

BIRTH = {"date": "1975/02/10", "time": "21:15:00", "zone": "-08:00", "lat": "47n36", "lon": "122w20"}


def _route(extra):
    req = cherrypy.serving.request
    req.method = 'POST'
    req.json = dict(BIRTH, hsys=0, zodiacal=0, tradition=False, predictive=False, ad=1, **extra)
    return json.loads(w.WebChartSrv().index())['chart']['almutenFiguris']


def _scan(extra):
    ctx = es.ScanContext(dict({'zone': BIRTH['zone'], 'gpsLat': 47.6, 'gpsLon': -122.3333, 'hsys': 0,
                               'zodiacal': 0, 'ad': 1}, **extra))
    jd = swe.julday(1975, 2, 11, 5.25)   # 1975-02-10 21:15 -08:00
    ctx._syz_lo, ctx._syz_hi = jd - 32, jd + 1
    cls = {}
    if extra.get('termsVariant') is not None:
        cls['termsVariant'] = extra['termsVariant']
    if extra.get('triplicity'):
        cls['triplicity'] = extra['triplicity']
    from astrostudy import perchart
    tok = perchart.push_classical_request(cls)
    try:
        return ext._almuten_winner(ctx.moment(jd), ctx)
    finally:
        perchart.pop_classical_request(tok)


@pytest.mark.parametrize('extra', [
    {},
    {'termsVariant': 1},
    {'termsVariant': 2, 'triplicity': 'Ptolemaic'},
    {'almutenTripMode': 'sectRulerOnly'},
])
def test_chart_route_almuten_equals_scan(extra):
    got = _route(extra)
    winner, totals = _scan(extra)
    assert got['totals'] == totals, (extra, got, totals)
    assert got['winner'] == winner


def test_route_value_moves_with_trip_mode():
    """开关真生效:同一盘「只计当值主」与缺省总分不同。"""
    assert _route({})['totals'] != _route({'almutenTripMode': 'sectRulerOnly'})['totals']
