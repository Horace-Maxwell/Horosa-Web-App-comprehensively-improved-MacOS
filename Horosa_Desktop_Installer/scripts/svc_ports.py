#!/usr/bin/env python3
"""本机两个后端的端口:单一来源(同一台机器同时跑两份代码检出时,第二份的服务起在另一组口上)。

与 Horosa-Web/start_horosa_local.sh 同名同缺省:HOROSA_CHART_PORT(排盘服务,缺省 8899)、HOROSA_SERVER_PORT(Java,缺省 9999)。
没设这两个环境变量时一切照旧。审计 / 核验脚本里凡「连本机后端」的地方一律从这里取,不再写死口号。
"""
import os
from urllib.parse import quote

CHART_PORT = int(os.environ.get("HOROSA_CHART_PORT") or 8899)
SERVER_PORT = int(os.environ.get("HOROSA_SERVER_PORT") or 9999)
CHART_ROOT = "http://127.0.0.1:%d" % CHART_PORT
SERVER_ROOT = "http://127.0.0.1:%d" % SERVER_PORT


def page_query():
    """主前端页面连本机后端的查询串(不带前导 ?/&):srv = Java 根;口号不是缺省时再带 chartSrv(排盘服务根不再按 :9999→:8899 推)。"""
    q = "srv=" + quote(SERVER_ROOT, safe="")
    if CHART_PORT != 8899 or SERVER_PORT != 9999:
        q += "&chartSrv=" + quote(CHART_ROOT, safe="")
    return q


if __name__ == "__main__":
    print(CHART_PORT, SERVER_PORT, page_query())
