#!/usr/bin/env bash
# verify_offline_pkg_install_e2e.sh —— 离线 .pkg 真装 e2e 门(制度化)。
#
# 背景(v3.5.0 离线包真机翻车,同日两案):
#   ① public:模板占位符 __OFFLINE_RUNTIME_ASSET__ 渲染表漏键 → postinstall 找不到内嵌档 → 降级;
#   ② private:内嵌 .tar.zst,而 macOS 系统 tar(libarchive 无 zstd)在 PKInstallSandbox 净化
#      PATH 下无第三方 zstd 兜底 → 解压必败 → 降级;App 首启读到旧版缓存报「版本不符」。
#   两案共同盲区:全链自检只测过「runtime 归档能启动服务」,从未测过「成品 .pkg 里的
#   postinstall 在安装沙盒等价环境下真装成功」。本脚本补上这最后一段,并写 stamp 供
#   preflight 哨兵绑定成品 pkg 校验(哈希不符/缺 stamp = 发布拦截)。
#
# 用法: verify_offline_pkg_install_e2e.sh <offline.pkg> <expected-runtime-version>
# 行为: pkgutil --expand-full 展开成品包 → 净化 PATH + HOROSA_RUNTIME_SHARED_ROOT 重定向
#       临时目录 真跑 Scripts/postinstall → 断言:无 pending 降级、runtime/current 落位、
#       runtime-manifest.json 版本 == 期望、install-source.json 写入。
set -euo pipefail
# [exit-guard] bash 3.2:set -u 因未赋值变量中止时,EXIT trap 里拿到的 $? 是 0(失败会被报成成功)。显式 exit 都经下面的
#   exit 记一笔;进 EXIT 时没记过 = 中止,按失败计。EXIT trap 一律写成 trap 'hx_on_exit <原处理>' EXIT(处理函数里读到的 $?
#   已是改判后的值);脚本末尾必须显式 exit。检查器 check_shell_exit_guard.py 机检。
HX_EXITED=0; exit(){ local _hx_s=$?; HX_EXITED=1; if [ "$#" -eq 0 ]; then builtin exit "${_hx_s}"; fi; builtin exit "$@"; }
hx_status(){ return "$1"; }
hx_on_exit(){ local _hx_r=$?; if [ "${_hx_r}" = "0" ] && [ "${HX_EXITED}" != "1" ]; then _hx_r=1; fi; set +e; hx_status "${_hx_r}"; "$@"; builtin exit "${_hx_r}"; }

PKG="${1:?用法: $0 <offline.pkg> <expected-runtime-version>}"
EXPECTED="${2:?缺 expected-runtime-version}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
INSTALLER_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
STAMP_PATH="${INSTALLER_ROOT}/build/offline-pkg-e2e.stamp"

[ -s "${PKG}" ] || { echo "e2e ERROR: pkg 不存在或为空: ${PKG}" >&2; exit 1; }

WORK="$(mktemp -d /tmp/horosa-pkg-e2e.XXXXXX)"
cleanup() { rm -rf "${WORK}"; }
trap 'hx_on_exit cleanup' EXIT

echo "[pkg-e2e] expanding ${PKG} …"
/usr/sbin/pkgutil --expand-full "${PKG}" "${WORK}/expanded"

POSTINSTALL="$(/usr/bin/find "${WORK}/expanded" -maxdepth 3 -type f -path '*Scripts/postinstall' | head -n 1)"
[ -n "${POSTINSTALL}" ] || { echo "e2e ERROR: 展开包内找不到 Scripts/postinstall" >&2; exit 1; }
PKG_SCRIPTS_DIR="$(dirname "${POSTINSTALL}")"

# 展开包内层面再验一次占位符/内嵌档(防 build 内联断言被绕过后仍出包)
if grep -nE '__[A-Z_]+__' "${POSTINSTALL}"; then
  echo "e2e ERROR: 成品包 postinstall 残留未替换占位符(见上行)" >&2; exit 1
fi
EMBED_NAME="$(sed -n 's/^ARCHIVE_NAME="\(.*\)"$/\1/p' "${POSTINSTALL}" | head -n 1)"
[ -n "${EMBED_NAME}" ] && [ -s "${PKG_SCRIPTS_DIR}/${EMBED_NAME}" ] \
  || { echo "e2e ERROR: 成品包 Scripts 缺内嵌档 ${EMBED_NAME:-<空>}" >&2; exit 1; }

SHARED="${WORK}/shared"
APP_IN_PAYLOAD="$(/usr/bin/find "${WORK}/expanded" -maxdepth 4 -type d -name '*.app' | head -n 1)"

echo "[pkg-e2e] running postinstall under sanitized PATH (shared→${SHARED}) …"
set +e
env -i \
  PATH=/usr/bin:/bin:/usr/sbin:/sbin \
  HOME="${WORK}" \
  HOROSA_RUNTIME_SHARED_ROOT="${SHARED}" \
  HOROSA_APP_PATH="${APP_IN_PAYLOAD:-${WORK}/no-app.app}" \
  /bin/bash "${POSTINSTALL}" "${PKG}" "/Applications" "/" > "${WORK}/postinstall.out" 2>&1 &
PI_PID=$!
# 看门狗:真装正常 1 分钟内完;超时(缺省 600 秒,HOROSA_PKG_E2E_TIMEOUT 可调)就杀整棵进程树、判红并打出卡在哪一步。
#   2026-12-10 实抓:没有看门狗时真装在调 App 二进制前被系统挡住近 6 小时,打包干等。
PI_LIMIT="${HOROSA_PKG_E2E_TIMEOUT:-600}"; PI_T=0; PI_RC=""
while /bin/kill -0 "${PI_PID}" >/dev/null 2>&1; do
  if [ "${PI_T}" -ge "${PI_LIMIT}" ]; then
    echo "e2e ERROR: 真装超过 ${PI_LIMIT} 秒未结束,判红;installer.log 最后几行(卡在这之后):" >&2
    [ -f "${SHARED}/installer.log" ] && tail -n 5 "${SHARED}/installer.log" | sed 's/^/  /' >&2
    /usr/bin/pkill -9 -P "${PI_PID}" >/dev/null 2>&1 || true
    /bin/kill -9 "${PI_PID}" >/dev/null 2>&1 || true
    PI_RC=124
    break
  fi
  /bin/sleep 1; PI_T=$((PI_T + 1))
done
if [ -z "${PI_RC}" ]; then wait "${PI_PID}"; PI_RC=$?; fi
set -e

tail -n 12 "${WORK}/postinstall.out" 2>/dev/null | sed 's/^/[pkg-e2e][postinstall] /'
[ -f "${SHARED}/installer.log" ] && tail -n 8 "${SHARED}/installer.log" | sed 's/^/[pkg-e2e][installer.log] /'

FAIL=""
[ ${PI_RC} -eq 0 ] || FAIL="postinstall 退出码 ${PI_RC}"
if [ -z "${FAIL}" ] && [ -f "${SHARED}/runtime-install-pending.txt" ]; then
  FAIL="安装降级 pending: $(cat "${SHARED}/runtime-install-pending.txt" 2>/dev/null | head -n 1)"
fi
if [ -z "${FAIL}" ]; then
  GOT_VER="$(/usr/bin/plutil -extract version raw -o - "${SHARED}/runtime/current/runtime-manifest.json" 2>/dev/null || true)"
  [ "${GOT_VER}" = "${EXPECTED}" ] || FAIL="runtime 版本 ${GOT_VER:-<无 manifest>} ≠ 期望 ${EXPECTED}"
fi
if [ -z "${FAIL}" ] && [ ! -s "${SHARED}/install-source.json" ]; then
  FAIL="install-source.json 未写入"
fi

PKG_SHA="$(/usr/bin/shasum -a 256 "${PKG}" | awk '{print $1}')"
mkdir -p "$(dirname "${STAMP_PATH}")"
if [ -n "${FAIL}" ]; then
  printf 'FAIL\t%s\t%s\t%s\n' "${PKG_SHA}" "${EXPECTED}" "${FAIL}" > "${STAMP_PATH}"
  echo "e2e FAIL: ${FAIL}" >&2
  exit 1
fi
printf 'OK\t%s\t%s\n' "${PKG_SHA}" "${EXPECTED}" > "${STAMP_PATH}"
echo "[pkg-e2e] OK: 离线包净化环境真装通过,runtime ${EXPECTED} 落位(stamp → ${STAMP_PATH})"
exit 0
