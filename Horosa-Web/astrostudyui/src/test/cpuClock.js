// 纯计算的耗时预算用 CPU 时间(用户态 + 内核态,毫秒)量,不用墙钟:
// 发版检查时全量 jest / pytest / 真浏览器审计常同时跑,墙钟里混进了等 CPU 的时间,
// 同一段代码单跑 14 ms、满载时量出 200+ ms —— 判的是「这段算法贵不贵」,不该随机器忙闲变红。
// 取本线程(跑测试的 JS 主线程)的 CPU 时间:进程级的 cpuUsage 会把并行 GC 等后台线程的时间累加进来,
// 分配多的用例在满载时可比墙钟还大(实测记录库写放大用例单跑 0.1–0.2 s、全量并跑时进程级量出 1.58 s)。
// 运行时没有线程级接口(Node < 23.9)时退回进程级。只用于没有定时器 / 网络等待的同步(或只等微任务)代码段;阈值不变。
const threadUsage = typeof process.threadCpuUsage === 'function' ? ()=>process.threadCpuUsage() : ()=>process.cpuUsage();

export function cpuNow(){
	const u = threadUsage();
	return (u.user + u.system) / 1000;
}
