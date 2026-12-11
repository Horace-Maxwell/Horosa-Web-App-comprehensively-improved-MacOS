#!/usr/bin/env bash
set -Eeuo pipefail
# [exit-guard] bash 3.2:set -u 因未赋值变量中止时,EXIT trap 里拿到的 $? 是 0(失败会被报成成功)。显式 exit 都经下面的
#   exit 记一笔;进 EXIT 时没记过 = 中止,按失败计。EXIT trap 一律写成 trap 'hx_on_exit <原处理>' EXIT(处理函数里读到的 $?
#   已是改判后的值);脚本末尾必须显式 exit。检查器 check_shell_exit_guard.py 机检。
HX_EXITED=0; exit(){ local _hx_s=$?; HX_EXITED=1; if [ "$#" -eq 0 ]; then builtin exit "${_hx_s}"; fi; builtin exit "$@"; }
hx_status(){ return "$1"; }
hx_on_exit(){ local _hx_r=$?; if [ "${_hx_r}" = "0" ] && [ "${HX_EXITED}" != "1" ]; then _hx_r=1; fi; set +e; hx_status "${_hx_r}"; "$@"; builtin exit "${_hx_r}"; }

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT_DIR="${ROOT}/Horosa-Web"
START_SH="${PROJECT_DIR}/start_horosa_local.sh"
STOP_SH="${PROJECT_DIR}/stop_horosa_local.sh"
BOOTSTRAP_SH="${ROOT}/scripts/mac/bootstrap_and_run.sh"
# pid 文件带端口后缀(与 start/stop_horosa_local.sh 同一会话隔离约定,preflight[96] 三文件互锚);
# WEB_PID_FILE 在 prepare_ports 定口后才能定名,见下方。Java/Python 的 pid 由 start 脚本自管,本文件不碰。
WEB_PID_FILE=""
UI_DIR="${PROJECT_DIR}/astrostudyui"

BUNDLED_RUNTIME_DIR="${ROOT}/runtime/mac"
BUNDLED_JAVA_HOME="${BUNDLED_RUNTIME_DIR}/java"
BUNDLED_PYTHON_BIN="${BUNDLED_RUNTIME_DIR}/python/bin/python3"
BOOTSTRAP_VENV_PY="${ROOT}/.runtime/mac/venv/bin/python3"
BUNDLE_DIR="${BUNDLED_RUNTIME_DIR}/bundle"
BUNDLE_JAR="${BUNDLE_DIR}/astrostudyboot.jar"
TARGET_JAR="${PROJECT_DIR}/astrostudysrv/astrostudyboot/target/astrostudyboot.jar"
BUNDLE_DIST_FILE="${BUNDLE_DIR}/dist-file"
BUNDLE_DIST="${BUNDLE_DIR}/dist"
BUNDLED_JAVA_CANDIDATES=(
  "${BUNDLED_JAVA_HOME}"
  "${ROOT}/.runtime/mac/java"
)

DIST_DIR="${PROJECT_DIR}/astrostudyui/dist-file"
DIAG_FILE="${HOROSA_DIAG_FILE:-${PROJECT_DIR}/.horosa-run-issues.log}"
DIAG_DIR="${HOROSA_DIAG_DIR:-${ROOT}/diagnostics}"
if [ -z "${HOROSA_DIAG_FILE:-}" ]; then
  DIAG_FILE="${DIAG_DIR}/horosa-run-issues.log"
fi
RUN_OK=0

mkdir -p "${DIAG_DIR}"
mkdir -p "$(dirname "${DIAG_FILE}")"
touch "${DIAG_FILE}" >/dev/null 2>&1 || true

diag_log() {
  local msg="$1"
  printf '[%s] [Horosa_Local] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "${msg}" >>"${DIAG_FILE}" 2>/dev/null || true
}

diag_tail() {
  local file="$1"
  local lines="${2:-80}"
  if [ ! -f "${file}" ]; then
    return
  fi
  diag_log "tail ${lines} lines: ${file}"
  while IFS= read -r line; do
    printf '[%s] [tail] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "${line}" >>"${DIAG_FILE}" 2>/dev/null || true
  done < <(tail -n "${lines}" "${file}" 2>/dev/null || true)
}

latest_service_log_dir() {
  ls -td "${PROJECT_DIR}/.horosa-local-logs"/* 2>/dev/null | head -n 1 || true
}

dump_runtime_diagnostics() {
  local latest_dir
  latest_dir="$(latest_service_log_dir)"
  if [ -n "${latest_dir}" ]; then
    diag_log "latest service log dir: ${latest_dir}"
    diag_tail "${latest_dir}/astrostudyboot.log" 120
    diag_tail "${latest_dir}/astropy.log" 120
  fi
  diag_tail "/tmp/horosa_local_web.log" 120
}

resolve_dist_dir() {
  if [ -f "${PROJECT_DIR}/astrostudyui/dist-file/index.html" ]; then
    DIST_DIR="${PROJECT_DIR}/astrostudyui/dist-file"
    return
  fi
  DIST_DIR="${PROJECT_DIR}/astrostudyui/dist"
}

load_brew_env() {
  if [ -x /opt/homebrew/bin/brew ]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  elif [ -x /usr/local/bin/brew ]; then
    eval "$(/usr/local/bin/brew shellenv)"
  fi
}

set_java_runtime() {
  local java_home="$1"
  local source_label="$2"
  if [ ! -x "${java_home}/bin/java" ]; then
    return 1
  fi
  if ! "${java_home}/bin/java" -version >/dev/null 2>&1; then
    return 1
  fi
  export JAVA_HOME="${java_home}"
  export PATH="${JAVA_HOME}/bin:${PATH}"
  export HOROSA_JAVA_BIN="${JAVA_HOME}/bin/java"
  echo "[预检] ${source_label}: ${JAVA_HOME}"
  return 0
}

detect_brew_java_home() {
  local formula=""
  local prefix=""
  local candidate=""

  load_brew_env
  if command -v brew >/dev/null 2>&1; then
    for formula in openjdk@17 openjdk; do
      if brew list --formula "${formula}" >/dev/null 2>&1; then
        prefix="$(brew --prefix "${formula}" 2>/dev/null || true)"
        candidate="${prefix}/libexec/openjdk.jdk/Contents/Home"
        if [ -x "${candidate}/bin/java" ]; then
          echo "${candidate}"
          return 0
        fi
      fi
    done
  fi

  for candidate in \
    /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
    /usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
    /opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home \
    /usr/local/opt/openjdk/libexec/openjdk.jdk/Contents/Home; do
    if [ -x "${candidate}/bin/java" ]; then
      echo "${candidate}"
      return 0
    fi
  done

  return 1
}

detect_system_java_home() {
  local java_home=""

  if [ -n "${JAVA_HOME:-}" ] && [ -x "${JAVA_HOME}/bin/java" ]; then
    echo "${JAVA_HOME}"
    return 0
  fi

  if command -v /usr/libexec/java_home >/dev/null 2>&1; then
    java_home="$(/usr/libexec/java_home -v 17 2>/dev/null || true)"
    if [ -n "${java_home}" ] && [ -x "${java_home}/bin/java" ]; then
      echo "${java_home}"
      return 0
    fi
  fi

  java_home="$(detect_brew_java_home 2>/dev/null || true)"
  if [ -n "${java_home}" ] && [ -x "${java_home}/bin/java" ]; then
    echo "${java_home}"
    return 0
  fi

  return 1
}

python_runtime_ready() {
  local py_bin="$1"
  if [ ! -x "${py_bin}" ]; then
    return 1
  fi
  "${py_bin}" - <<'PY' >/dev/null 2>&1
import importlib.util as iu
mods = ("cherrypy", "jsonpickle", "swisseph", "joblib", "numpy", "scipy", "sklearn")
missing = [m for m in mods if iu.find_spec(m) is None]
raise SystemExit(1 if missing else 0)
PY
}

set_python_runtime() {
  local py_bin="$1"
  local source_label="$2"
  if ! python_runtime_ready "${py_bin}"; then
    return 1
  fi
  export HOROSA_PYTHON="${py_bin}"
  echo "[预检] ${source_label}: ${HOROSA_PYTHON}"
  return 0
}

detect_system_python_bin() {
  local candidate=""
  for candidate in python3 python; do
    if command -v "${candidate}" >/dev/null 2>&1; then
      command -v "${candidate}"
      return 0
    fi
  done
  return 1
}

bootstrap_missing_runtime() {
  local reason="${1:-运行时依赖不可用}"
  if [ "${HOROSA_BOOTSTRAP_ON_MISSING_RUNTIME:-0}" = "1" ]; then
    return 1
  fi
  if [ ! -x "${BOOTSTRAP_SH}" ]; then
    return 1
  fi

  echo "[预检] ${reason}，自动执行一键部署脚本补齐依赖..."
  export HOROSA_BOOTSTRAP_ON_MISSING_RUNTIME=1
  export HOROSA_SKIP_TOOLCHAIN_INSTALL="${HOROSA_SKIP_TOOLCHAIN_INSTALL:-0}"
  export HOROSA_SKIP_DB_SETUP="${HOROSA_SKIP_DB_SETUP:-1}"
  export HOROSA_SKIP_BUILD="${HOROSA_SKIP_BUILD:-1}"
  exec "${BOOTSTRAP_SH}"
}

use_bundled_runtime() {
  local java_home=""
  local candidate=""
  local allow_system_python="${HOROSA_ALLOW_SYSTEM_PYTHON:-0}"

  for candidate in "${BUNDLED_JAVA_CANDIDATES[@]}"; do
    if set_java_runtime "${candidate}" "使用项目内 Java runtime"; then
      break
    fi
  done

  if [ -z "${HOROSA_JAVA_BIN:-}" ]; then
    java_home="$(detect_system_java_home 2>/dev/null || true)"
    if [ -n "${java_home}" ]; then
      set_java_runtime "${java_home}" "使用系统 Java runtime"
    fi
  fi

  # 注:绝不回退 PATH 上的裸 `java`——无 Xcode CLT 的全新 Mac 上 /usr/bin/java 是会弹
  # 「需要安装 JDK」系统框的桩;真实 JDK 已被上方 java_home/brew 探测覆盖,探不到就走 bootstrap。

  if [ -z "${HOROSA_JAVA_BIN:-}" ]; then
    echo "[预检] 未检测到项目内 Java runtime，且系统 Java 不可用。"
    bootstrap_missing_runtime "未检测到可用 Java runtime" || true
  fi

  if [ -z "${HOROSA_JAVA_BIN:-}" ]; then
    echo "[预检] Java 仍不可用，请先双击 Horosa_OneClick_Mac.command 完成初始化。"
    exit 1
  fi

  local requested_python="${HOROSA_PYTHON:-}"
  local system_python=""
  unset HOROSA_PYTHON || true

  if [ -n "${requested_python}" ]; then
    if ! set_python_runtime "${requested_python}" "使用外部指定 Python runtime"; then
      echo "[预检] 外部指定 Python runtime 缺少依赖，继续探测: ${requested_python}"
    fi
  fi

  if [ -z "${HOROSA_PYTHON:-}" ] && [ -x "${BOOTSTRAP_VENV_PY}" ]; then
    if ! set_python_runtime "${BOOTSTRAP_VENV_PY}" "使用一键脚本生成 Python runtime"; then
      echo "[预检] 一键脚本生成 Python runtime 缺少依赖，继续探测。"
    fi
  fi

  if [ -z "${HOROSA_PYTHON:-}" ] && [ -x "${BUNDLED_PYTHON_BIN}" ]; then
    if ! set_python_runtime "${BUNDLED_PYTHON_BIN}" "使用项目内 Python runtime"; then
      echo "[预检] 项目内 Python runtime 缺少依赖，继续探测系统 Python。"
    fi
  fi

  if [ "${allow_system_python}" = "1" ] && [ -z "${HOROSA_PYTHON:-}" ]; then
    system_python="$(detect_system_python_bin 2>/dev/null || true)"
    if [ -n "${system_python}" ]; then
      if ! set_python_runtime "${system_python}" "使用系统 Python runtime"; then
        echo "[预检] 系统 Python 缺少依赖: ${system_python}"
      fi
    fi
  fi

  if [ -z "${HOROSA_PYTHON:-}" ]; then
    bootstrap_missing_runtime "未检测到项目内 Python runtime，自动补齐一致运行环境" || true
  fi

  if [ -z "${HOROSA_PYTHON:-}" ] || ! python_runtime_ready "${HOROSA_PYTHON}"; then
    if [ "${allow_system_python}" != "1" ]; then
      echo "[预检] 未启用系统 Python 回退。为保证主限法与桌面包/主仓库一致，请先双击 Horosa_OneClick_Mac.command 完成初始化。"
    else
      echo "[预检] Python 仍不可用，请先双击 Horosa_OneClick_Mac.command 完成初始化。"
    fi
    exit 1
  fi
}

ensure_backend_artifact() {
  if [ -f "${TARGET_JAR}" ]; then
    return
  fi
  if [ -f "${BUNDLE_JAR}" ]; then
    echo "[预检] 目标 jar 缺失，使用仓库内预打包 jar 回填。"
    mkdir -p "$(dirname "${TARGET_JAR}")"
    cp -f "${BUNDLE_JAR}" "${TARGET_JAR}"
    return
  fi

  if [ "${HOROSA_BOOTSTRAP_ON_MISSING_BACKEND:-0}" = "1" ]; then
    return
  fi

  if [ -x "${BOOTSTRAP_SH}" ]; then
    echo "[预检] 后端 jar 缺失，自动执行一键部署脚本构建后端..."
    export HOROSA_BOOTSTRAP_ON_MISSING_BACKEND=1
    HOROSA_SKIP_DB_SETUP="${HOROSA_SKIP_DB_SETUP:-1}" \
      HOROSA_SKIP_LAUNCH=1 \
      HOROSA_SKIP_BUILD=0 \
      HOROSA_SKIP_TOOLCHAIN_INSTALL="${HOROSA_SKIP_TOOLCHAIN_INSTALL:-0}" \
      "${BOOTSTRAP_SH}" || true
  fi

  if [ -f "${TARGET_JAR}" ]; then
    return
  fi
  if [ -f "${BUNDLE_JAR}" ]; then
    echo "[预检] 使用一键部署产出的 bundle jar 回填后端。"
    mkdir -p "$(dirname "${TARGET_JAR}")"
    cp -f "${BUNDLE_JAR}" "${TARGET_JAR}"
    return
  fi

  echo "[预检] 后端 jar 仍不可用，请先执行 Horosa_OneClick_Mac.command。"
  exit 1
}

ensure_frontend_artifact() {
  resolve_dist_dir
  if [ -f "${DIST_DIR}/index.html" ]; then
    return
  fi

  if [ -f "${BUNDLE_DIST_FILE}/index.html" ]; then
    echo "[预检] 前端 dist-file 缺失，使用仓库内预打包文件回填。"
    mkdir -p "${PROJECT_DIR}/astrostudyui/dist-file"
    rsync -a --delete "${BUNDLE_DIST_FILE}/" "${PROJECT_DIR}/astrostudyui/dist-file/"
  elif [ -f "${BUNDLE_DIST}/index.html" ]; then
    echo "[预检] 前端 dist 缺失，使用仓库内预打包文件回填。"
    mkdir -p "${PROJECT_DIR}/astrostudyui/dist"
    rsync -a --delete "${BUNDLE_DIST}/" "${PROJECT_DIR}/astrostudyui/dist/"
  fi
  resolve_dist_dir
}

repair_frontend_entry_assets() {
  local index_file="$1/index.html"
  local static_dir="$1/static"
  if [ ! -f "${index_file}" ]; then
    return
  fi
  if ! grep -qE '"/static/umi\.[^"]+\.(js|css)"' "${index_file}"; then
    return
  fi
  if ls "${static_dir}"/umi.*.js >/dev/null 2>&1 && ls "${static_dir}"/umi.*.css >/dev/null 2>&1; then
    return
  fi
  if ! ls "$1"/umi.*.js >/dev/null 2>&1 && ! ls "$1"/umi.*.css >/dev/null 2>&1; then
    return
  fi
  mkdir -p "${static_dir}"
  cp -f "$1"/umi.*.js "${static_dir}/" 2>/dev/null || true
  cp -f "$1"/umi.*.css "${static_dir}/" 2>/dev/null || true
}

# zip 解压会丢执行位:能修就自动修(本脚本既然在跑,就有权限 chmod 兄弟文件)。
for _dep_script in "${START_SH}" "${STOP_SH}"; do
  if [ -f "${_dep_script}" ] && [ ! -x "${_dep_script}" ]; then
    chmod +x "${_dep_script}" 2>/dev/null || true
  fi
done
if [ ! -x "${START_SH}" ] || [ ! -x "${STOP_SH}" ]; then
  echo "缺少可执行脚本：${START_SH} 或 ${STOP_SH}"
  read -r -p "按回车退出..." _
  exit 1
fi

ensure_frontend_build() {
  resolve_dist_dir
  local dist_index="${DIST_DIR}/index.html"
  local force_build="${HOROSA_FORCE_UI_BUILD:-0}"

  # 快启语义:有产物即用(过期判定由 Horosa_OneClick_Mac.command 入口负责——它检测到
  # 源码更新会改走 bootstrap 重建;直接双击本文件则以速度优先,HOROSA_FORCE_UI_BUILD=1 可强制)。
  if [ "${force_build}" != "1" ] && [ -f "${dist_index}" ]; then
    echo "[0/4] 使用已打包前端文件（如需重建请设置 HOROSA_FORCE_UI_BUILD=1）。"
    return
  fi

  local should_build=0

  if [ ! -f "${dist_index}" ] || [ "${force_build}" = "1" ]; then
    should_build=1
  fi

  if [ "${should_build}" = "1" ]; then
    if command -v npm >/dev/null 2>&1; then
      echo "[0/4] 检测到前端有新改动，正在自动构建..."
      (
        cd "${UI_DIR}"
        if [ ! -d "node_modules" ]; then
          echo "[0/4] 未检测到 node_modules，先执行 npm install..."
          npm install --legacy-peer-deps
        fi
        npm run build:file
      )
      resolve_dist_dir
      dist_index="${DIST_DIR}/index.html"
      if [ ! -f "${dist_index}" ]; then
        echo "前端构建完成但未找到 ${dist_index}"
        exit 1
      fi
    elif [ -f "${dist_index}" ]; then
      echo "[0/4] 检测到前端源码有更新，但当前无 npm；使用现有静态文件继续启动。"
    else
      echo "前端静态文件缺失，且当前环境无 npm，无法自动构建。"
      echo "请先点击 Horosa_OneClick_Mac.command 自动安装并构建。"
      exit 1
    fi
  else
    echo "[0/4] 前端构建已是最新，跳过自动构建。"
  fi
}

WEB_PORT="${HOROSA_WEB_PORT:-8000}"
CHART_PORT="${HOROSA_CHART_PORT:-8899}"
BACKEND_PORT="${HOROSA_SERVER_PORT:-9999}"
WEB_PID=""
BROWSER_PID=""
SAFARI_WINDOW_ID=""
BACKEND_STARTED=0
BROWSER_PROFILE_DIR="${PROJECT_DIR}/.horosa-browser-profile"
NO_BROWSER="${HOROSA_NO_BROWSER:-0}"
KEEP_SERVICES_RUNNING="${HOROSA_KEEP_SERVICES_RUNNING:-1}"
mkdir -p "${BROWSER_PROFILE_DIR}"

port_listening() {
  local port="$1"
  # 弃用 lsof(与 start/stop 脚本同一铁律):lsof 遍历全系统进程 FD,遇到卡死进程单次可
  # stall 30~100s;本函数在启动路径高频调用。netstat 只读内核表 ~0.006s。
  # ⚠️ awk 绝不提前 exit:set -o pipefail 下 awk 早退让 netstat 吃 SIGPIPE → 误判未监听。
  netstat -anv -p tcp 2>/dev/null \
    | awk -v port="${port}" '$6 == "LISTEN" && $4 ~ ("[.:]" port "$") { exit_found=1 }
                             END { exit exit_found ? 0 : 1 }'
}

port_listener_pids() {
  local port="$1"
  # macOS `netstat -anv` 第 4 列=本地地址、第 6 列=状态、第 11 列=pid(新版 macOS 是「进程名:pid」,取最后一个冒号之后)。
  netstat -anv -p tcp 2>/dev/null \
    | awk -v port="${port}" '$6 == "LISTEN" && $4 ~ ("[.:]" port "$") { p = $11; sub(/^.*:/, "", p); print p }' \
    | sort -u || true
}

process_command() {
  local pid="$1"
  ps -p "${pid}" -o command= 2>/dev/null || true
}

port_owned_by_project() {
  local port="$1"
  local pid=""
  local cmd=""
  local pids
  pids="$(port_listener_pids "${port}")"
  if [ -z "${pids}" ]; then
    return 1
  fi
  for pid in ${pids}; do
    cmd="$(process_command "${pid}")"
    if [ -n "${cmd}" ] && grep -Fq "${ROOT}" <<< "${cmd}"; then
      return 0
    fi
  done
  return 1
}

find_free_port() {
  local port="$1"
  while port_listening "${port}"; do
    port=$((port + 1))
  done
  echo "${port}"
}

prepare_ports() {
  local auto_alt=0

  if port_listening "${CHART_PORT}" && ! port_owned_by_project "${CHART_PORT}"; then
    CHART_PORT="$(find_free_port 18899)"
    auto_alt=1
  fi
  if port_listening "${BACKEND_PORT}" && ! port_owned_by_project "${BACKEND_PORT}"; then
    BACKEND_PORT="$(find_free_port 19999)"
    auto_alt=1
  fi
  if port_listening "${WEB_PORT}" && ! port_owned_by_project "${WEB_PORT}"; then
    WEB_PORT="$(find_free_port 18000)"
    auto_alt=1
  fi

  export HOROSA_CHART_PORT="${CHART_PORT}"
  export HOROSA_SERVER_PORT="${BACKEND_PORT}"
  export HOROSA_WEB_PORT="${WEB_PORT}"
  export HOROSA_SERVER_ROOT="http://127.0.0.1:${BACKEND_PORT}"
  # 端口定案后才能定 pid 文件名(端口后缀=会话隔离,stop 脚本按同名回收)。
  WEB_PID_FILE="${PROJECT_DIR}/.horosa_web.${WEB_PORT}.pid"

  if [ "${auto_alt}" = "1" ]; then
    echo "[预检] 默认端口被其他副本占用，自动切换到 chart=${CHART_PORT} backend=${BACKEND_PORT} web=${WEB_PORT}"
    diag_log "selected alternate ports: chart=${CHART_PORT} backend=${BACKEND_PORT} web=${WEB_PORT}"
  fi
}

is_horosa_web_listener() {
  local pid="$1"
  local cmdline=""
  local cwd=""

  cmdline="$(ps -p "${pid}" -o command= 2>/dev/null || true)"
  if [[ "${cmdline}" != *"http.server"* ]]; then
    return 1
  fi

  if [[ "${cmdline}" == *"${PROJECT_DIR}/astrostudyui/dist"* ]]; then
    return 0
  fi

  cwd="$(
    lsof -a -p "${pid}" -d cwd -Fn 2>/dev/null \
      | sed -n 's/^n//p' \
      | head -n 1
  )"
  if [[ "${cwd}" == "${PROJECT_DIR}/astrostudyui/dist"* ]]; then
    return 0
  fi

  return 1
}

cleanup_stale_horosa_web_listener() {
  local port="$1"
  local pids=""
  local pid=""
  local cleaned=0

  pids="$(port_listener_pids "${port}")"
  if [ -z "${pids}" ]; then
    return 0
  fi

  for pid in ${pids}; do
    if ! is_horosa_web_listener "${pid}"; then
      continue
    fi
    echo "[2/4] 检测到旧的 Horosa 网页进程占用端口 ${port} (pid ${pid})，自动清理..."
    diag_log "cleanup stale web listener pid=${pid} on port=${port}"
    kill "${pid}" >/dev/null 2>&1 || true
    sleep 0.6
    if kill -0 "${pid}" >/dev/null 2>&1; then
      kill -9 "${pid}" >/dev/null 2>&1 || true
    fi
    cleaned=1
  done

  if [ "${cleaned}" = "1" ]; then
    sleep 0.2
  fi

  return 0
}

launch_detached() {
  local log_file="$1"
  shift
  if command -v setsid >/dev/null 2>&1; then
    nohup setsid "$@" </dev/null >"${log_file}" 2>&1 &
  else
    nohup "$@" </dev/null >"${log_file}" 2>&1 &
  fi
  local pid="$!"
  disown "${pid}" >/dev/null 2>&1 || true
  printf '%s\n' "${pid}"
}

pick_browser_bin() {
  local candidates=(
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
    "/Applications/Chromium.app/Contents/MacOS/Chromium"
  )
  local bin
  for bin in "${candidates[@]}"; do
    if [ -x "${bin}" ]; then
      echo "${bin}"
      return 0
    fi
  done
  return 1
}

launch_chromium_app_window() {
  local url="$1"
  local bin=""
  bin="$(pick_browser_bin)" || return 1

  "${bin}" \
    --user-data-dir="${BROWSER_PROFILE_DIR}" \
    --app="${url}" \
    --no-first-run \
    --no-default-browser-check \
    --disable-features=DialMediaRouteProvider >/dev/null 2>&1 &
  BROWSER_PID="$!"
  BROWSER_BIN="${bin}"
  return 0
}

launch_safari_window() {
  local url="$1"
  local window_id=""

  if ! command -v osascript >/dev/null 2>&1; then
    return 1
  fi

  window_id="$(
    osascript - "${url}" 2>/dev/null <<'OSA'
on run argv
  set targetUrl to item 1 of argv
  tell application "Safari"
    activate
    make new document with properties {URL:targetUrl}
    delay 0.2
    try
      return (id of front window) as text
    on error
      return ""
    end try
  end tell
end run
OSA
  )"

  if [[ "${window_id}" =~ ^[0-9]+$ ]]; then
    echo "${window_id}"
    return 0
  fi
  return 1
}

safari_window_exists() {
  local window_id="$1"
  local exists=""

  exists="$(
    osascript - "${window_id}" 2>/dev/null <<'OSA'
on run argv
  set targetId to item 1 of argv as integer
  tell application "Safari"
    if (exists window id targetId) then
      return "1"
    else
      return "0"
    end if
  end tell
end run
OSA
  )" || return 1

  [ "${exists}" = "1" ]
}

wait_for_safari_window_close() {
  local window_id="$1"
  while safari_window_exists "${window_id}"; do
    sleep 1
  done
}

cleanup() {
  local code=$?
  set +e
  local should_stop=1

  if [ "${RUN_OK}" = "1" ] && [ "${KEEP_SERVICES_RUNNING}" = "1" ]; then
    should_stop=0
  fi

  if [ "${RUN_OK}" != "1" ]; then
    diag_log "run failed or interrupted, exit_code=${code}"
    dump_runtime_diagnostics
    diag_log "===== run end (failed) ====="
    echo "[诊断] 已记录到：${DIAG_FILE}"
  fi

  if [ "${should_stop}" = "1" ]; then
    "${STOP_SH}" >/dev/null 2>&1 || true
  fi

  return "${code}"
}
trap 'hx_on_exit cleanup' EXIT; trap cleanup INT TERM HUP

echo "[诊断] 运行问题会记录到：${DIAG_FILE}"
diag_log "===== run begin pid=$$ cwd=${ROOT} ====="
diag_log "env HOROSA_STARTUP_TIMEOUT=${HOROSA_STARTUP_TIMEOUT:-} HOROSA_FORCE_UI_BUILD=${HOROSA_FORCE_UI_BUILD:-0} HOROSA_SKIP_UI_BUILD=${HOROSA_SKIP_UI_BUILD:-0}"

# 快路径提速:三默认口全空(netstat 毫秒级)就没有可清理的残留,跳过 stop+等待(省 ~1.3s);
# 有监听才走清理(端口后缀 pid + 指纹校验由 stop 脚本保证只动本产品服务)。
if port_listening "${CHART_PORT}" || port_listening "${BACKEND_PORT}" || port_listening "${WEB_PORT}"; then
  echo "[预检] 检测到默认端口有监听,执行启动前残留清理..."
  "${STOP_SH}" >/dev/null 2>&1 || true
  sleep 0.3
else
  echo "[预检] 默认端口空闲,跳过残留清理。"
fi

prepare_ports

use_bundled_runtime
ensure_backend_artifact
ensure_frontend_artifact
repair_frontend_entry_assets "${DIST_DIR}"

resolve_dist_dir
if [ ! -d "${DIST_DIR}" ] || [ ! -f "${DIST_DIR}/index.html" ]; then
  echo "前端静态文件不存在：${DIST_DIR}/index.html"
  echo "请先点击 Horosa_OneClick_Mac.command 自动安装并构建。"
  read -r -p "按回车退出..." _
  exit 1
fi

ensure_frontend_build
resolve_dist_dir
repair_frontend_entry_assets "${DIST_DIR}"

echo "[1/4] 启动本地后端服务..."
export HOROSA_SKIP_UI_BUILD="${HOROSA_SKIP_UI_BUILD:-0}"
export HOROSA_DIAG_FILE="${DIAG_FILE}"
export HOROSA_DIAG_DIR="${DIAG_DIR}"
if ! "${START_SH}"; then
  if port_listening "${CHART_PORT}" || port_listening "${BACKEND_PORT}"; then
    echo "[1/4] 检测到端口占用，尝试回收残留后重试一次..."
    diag_log "start_horosa_local failed with occupied port, retry after stop"
    "${STOP_SH}" >/dev/null 2>&1 || true
    sleep 1
    if ! "${START_SH}"; then
      diag_log "start_horosa_local retry failed"
      exit 1
    fi
  else
    diag_log "start_horosa_local failed"
    exit 1
  fi
fi
BACKEND_STARTED=1

echo "[2/4] 启动本地网页服务 (127.0.0.1:${WEB_PORT})..."
if port_listening "${WEB_PORT}"; then
  cleanup_stale_horosa_web_listener "${WEB_PORT}" || true
fi

if port_listening "${WEB_PORT}"; then
  echo "端口 ${WEB_PORT} 已被占用，请先释放后重试。"
  diag_log "port ${WEB_PORT} is occupied by non-horosa process, startup aborted"
  lsof -nP -iTCP:"${WEB_PORT}" -sTCP:LISTEN >>"${DIAG_FILE}" 2>/dev/null || true
  exit 1
fi

WEB_PY="${HOROSA_PYTHON:-python3}"
WEB_PID="$(launch_detached /tmp/horosa_local_web.log "${WEB_PY}" -m http.server "${WEB_PORT}" --bind 127.0.0.1 --directory "${DIST_DIR}")"
printf '%s\n' "${WEB_PID}" >"${WEB_PID_FILE}"

for _ in $(seq 1 20); do
  if port_listening "${WEB_PORT}"; then
    break
  fi
  sleep 0.2
done

if ! port_listening "${WEB_PORT}"; then
  echo "本地网页服务启动失败，日志：/tmp/horosa_local_web.log"
  rm -f "${WEB_PID_FILE}"
  exit 1
fi

SERVER_ROOT_ENCODED="$("${HOROSA_PYTHON:-python3}" - <<PY
import urllib.parse
print(urllib.parse.quote("http://127.0.0.1:${BACKEND_PORT}", safe=''))
PY
)"
URL="http://127.0.0.1:${WEB_PORT}/index.html?srv=${SERVER_ROOT_ENCODED}&v=$(date +%s)"

echo "[3/4] 打开网页..."
BROWSER_BIN=""
if [ "${NO_BROWSER}" = "1" ]; then
  echo "HOROSA_NO_BROWSER=1，跳过打开浏览器（仅用于命令行自检）。"
  echo "访问地址：${URL}"
  if [ "${KEEP_SERVICES_RUNNING}" = "1" ]; then
    echo "本地服务已常驻。手动停止：${STOP_SH}"
  else
    echo "按回车后停止本地服务。"
    read -r _
  fi
elif [ "${KEEP_SERVICES_RUNNING}" != "1" ] && SAFARI_WINDOW_ID="$(launch_safari_window "${URL}")"; then
  echo "[4/4] 已使用 Safari 打开：${URL}"
  echo "关闭该 Safari 窗口后，将自动停止本地服务。"
  wait_for_safari_window_close "${SAFARI_WINDOW_ID}"
elif [ "${KEEP_SERVICES_RUNNING}" != "1" ] && launch_chromium_app_window "${URL}"; then
  echo "[4/4] 已启动可跟踪窗口：${URL}"
  echo "关闭这个独立窗口后，将自动停止本地服务。"
  wait "${BROWSER_PID}" || true
elif command -v open >/dev/null 2>&1 && open -a "Safari" "${URL}" >/dev/null 2>&1; then
  echo "[4/4] 已使用 Safari 打开：${URL}"
  if [ "${KEEP_SERVICES_RUNNING}" = "1" ]; then
    echo "本地服务已常驻。手动停止：${STOP_SH}"
  else
    echo "关闭网页后按回车，将自动停止本地服务。"
    read -r _
  fi
elif launch_chromium_app_window "${URL}"; then

  echo "[4/4] 已启动：${URL}"
  if [ "${KEEP_SERVICES_RUNNING}" = "1" ]; then
    echo "本地服务已常驻。手动停止：${STOP_SH}"
  else
    echo "关闭这个独立窗口后，将自动停止本地服务。"
    wait "${BROWSER_PID}" || true
  fi
else
  echo "未检测到 Chrome/Edge/Brave/Chromium，改用系统默认浏览器打开。"
  open "${URL}" || true
  if [ "${KEEP_SERVICES_RUNNING}" = "1" ]; then
    echo "本地服务已常驻。手动停止：${STOP_SH}"
  else
    echo "关闭网页后按回车，将自动停止本地服务。"
    read -r _
  fi
fi

if [ "${KEEP_SERVICES_RUNNING}" = "1" ]; then
  RUN_OK=1
  diag_log "run success, keep_running=1, web_url=${URL}"
  diag_log "===== run end (success) ====="
  trap - EXIT INT TERM HUP
  exit 0
fi

echo "网页已关闭，正在停止本地服务..."
RUN_OK=1
diag_log "run success, web_url=${URL}"
diag_log "===== run end (success) ====="
exit 0
