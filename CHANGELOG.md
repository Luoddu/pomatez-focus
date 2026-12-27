## 0.1.0-preview.193

- 「统计」中的科学专注可查看本机近 7 天或近 30 天的用时趋势。折线表示每日总时长，双色柱分别表示 B 站和小红书。点日期可查看明细，未采集到的日期留空。

## 0.1.0-preview.192

- 饭后自评可以点选近 15 天任意一餐的圆点，补记或调整已存评分，也可以一键回到今天。
- 农场和健康卡在桌面并排时保持固定高度，任务较少时留出更多任务区空间。
- 在概览的「统计」页查看科学专注本机今日实测时长、B 站和小红书用时占比及采集时间。首页保持原来的额度圆环。

## 0.1.0-preview.190

- 累计收获与旗杆移到节气旁，移除底部周收获栏。农场和健康各用一张卡片，标题对齐。
- 饱腹感滑条从浅绿渐变到绿色、黄色、红色和深红。7.6–9 分显示黄色，超过 9 分转红，10 分起加感叹号。

## 0.1.0-preview.189

- 番茄农场独占左侧，右侧上方是饭后自评，下方是身体趋势。节气紧邻农场标题，收获数字与旗子、田地就近排列。

## 0.1.0-preview.188

- 身体趋势随记录从近 15 天逐日延长到近两个月，也可以手动选择固定范围。
- 饭后自评 5–7.5 分显示绿色，低于 5 分显示浅绿，高于 7.5 分转红，10 分起加感叹号并逐步加深。近 15 天的历史评分同步使用新配色。

## 0.1.0-preview.187

- 三餐饭后自评支持 0 到 12 分。近 15 天按早、午、晚三行展示，周末有浅色底纹，未记录保持灰色。自评保存在本机，不参与热量计算。
- 身体趋势用圆点表示实际记录，虚线连接缺失日期。支持切换近 15 天和近两个月，称重、饮食、运动和目标仍可从「记录」进入。
- 未选任务时，原专注按钮直接启动「整理科研上下文」，计入科研番茄。选中任务时保留原任务。
- 从公开版 141 更新还会获得新版概览和月历、快速记录、睡眠与运动视图、番茄余时接续和同步修复。

## 0.1.0-preview.135

- 合并公开134共享额度/逐日图表与本机任务完成修复，保留133睡眠接口。
- 右键区分“完成这个番茄”和“完成整个任务”；整个任务完成后不再每日生成，离线意图保留并可重试。
- NAS尚未部署，物理跨电脑互锁仍需单独接入验收；不会改变现有额度规则。

## 0.1.0-preview.134

- 新增B站/小红书近7天、近30天逐日统计，点击日期查看裁剪到当天的浏览时段；缺失记录不当作零使用。
- 新增共享额度服务和桌面连接入口，统一每日余额、放行/冷静截止时间；短时许可先预留，断网不领新额度。
- 新浏览器配套支持共享许可到期限制，跨设备统计由服务按北京时间逐日汇总，不上传标题或URL。
- 已完成本机HTTPS双客户端与桌面原生桥验证；NAS尚未部署，实际跨电脑共享须先配置统一服务及更新配套，不能仅安装此版便视为云端互锁生效。

## 0.1.0-preview.133

- 新增本机睡眠打卡stdio接口，支持就寝/起床、补记更正、按日起床日归档和区间达标统计。
- 默认23:30就寝、07:40–08:00起床；自报休息时段与真实睡眠区分，保留缺失值与跨重启去重。
- Hermes接入文档见docs/SLEEP-API.md；尚未注册微信Hermes工具或同步睡眠数据到云端。

## 0.1.0-preview.132

- 修复已完成多个番茄后追加新分解时被旧记录误判为已收的问题；新增番茄保持待完成、可选择开始。
- 只修本地完成显示匹配，保留临时任务回执绑定和既有专注记录。

## 0.1.0-preview.131

- 恢复今日旅程仅整点的紧凑刻度；分钟起止和预计/计划说明仅在悬停详情显示。
- 实际开始小时绑定该记录的第一个番茄，修复同一记录跨预设阶段时刻度落到后续番茄的问题。

## 0.1.0-preview.130

- 今日旅程按每段实际专注显示分钟级开始和结束；多番茄共用记录的真实起止，不再只显示整点或遗漏结束时间。
- 未来参考明确标记预计/计划；窄窗可横向查看完整标签，历史记录与模板不变。

## 0.1.0-preview.129

- 今日旅程的吃饭、小憩、健身快捷按钮按当前番茄完成进度显示状态；确认新番茄后立即恢复可记录下一次，不必等待云同步。
- 再次点击只撤回当前轮的活动，不再取消上一轮历史；历史时间轴及重启后记录保持。

## 0.1.0-preview.128

- 浏览器配套1.3.1修复严格模式的状态／回执循环：相同提醒不会持续往返发送，新提醒及断线保护保持。
- 安装／更新配套改为异步注册检查，等待PowerShell期间App继续响应；并发安装拒绝，失败后可正常重试。
- 本次针对两个已复现的阻塞／消息负担问题；日常偶发整窗卡顿尚不能据此宣称全部解决。

## 0.1.0-preview.127

- 新增严格督促：工作日固定12个有效番茄后，B站和小红书按原监测累计每天最多15分钟，达标后仍不能关闭督促；未核实的用时不会当成免费额度。
- 接入Focuser MIT薄适配的游戏程序匹配与先关闭/延迟终止，覆盖常见游戏平台及默认Steam/Epic目录，可添加具体游戏目录；系统、自身和错误进程身份受保护。
- 浏览器配套1.3增加游戏域名请求拦截，规则跨浏览器重启保留；严格模式遇断线或状态恢复失败保持娱乐页面限制，并显示网站规则确认状态。
- 严格模式每天22:59弹出保存工作提醒，支持稍晚启动/休眠恢复补提醒；不自动关闭工作软件或关机。
- 需更新并重新加载Edge配套，在科学专注设置启用严格督促。程序拦截和晚间提醒依赖农场运行；不宣称拦截未知游戏、所有镜像或未装配套的其他浏览器。

## 0.1.0-preview.126

- 飞书连接错误区分超时、DNS、TLS、连接重置、响应过大和中断，显示安全的读写阶段与错误码。
- 修复响应中途断开未正确收口的问题，保留原记录并释放同步锁；不盲目重发写入。
- 手动同步错误提示保留具体失败阶段。

## 0.1.0-preview.125

- 今日旅程立即显示当天本地已保存的番茄，不再等待飞书同步。
- 超出预设数量的实际完成番茄补齐显示并可查看详情；不增加预设，数量修正或删除后同步更新。

## 0.1.0-preview.124

- 飞书1254607“数据暂未就绪”在番茄记账/历史归档时等待后自动核对重试一次，保留原ID与写入锁，不重复累计。
- 此错误明确显示云端数据尚未就绪及读取/写入阶段，不再泛化为检查权限；持续失败保留本地记录供稍后重试。

## 0.1.0-preview.123

- 整理事项的项目目录改为本次应用会话复用，不再每分钟重新等待；新增项目可点“刷新项目”。
- 项目加载中也可明确选择暂不归属完成整理；刷新保留已有列表和选择，失败可重试，项目消失时提示重新选择。

## 0.1.0-preview.122

- 统计页重排为两列六张卡片：科研投入、专注趋势、每日收获与区间合计、作息时段、时段热力；窄窗自动改为单列。
- 去掉鼓励式文案和装饰标签，统一卡片标题、留白与背景，以统计数据为主。

## 0.1.0-preview.121

- 统计页居中并限制最大宽度，大屏不再横向拉散。
- 趋势图增加高度，卡片间距统一，保留窄窗和竖屏自适应。

## 0.1.0-preview.120

- 专注积累的右键与修改统一番茄类型，尚未发送的修改可继续编辑，本地立即显示最新结果。
- 四象限右键改为轻量的番茄类型选择，同任务已加载历史与后续本地番茄一起变色，不再等待读取真实项目目录。
- 本地保存完成立即更新四象限，部分完成仍可继续；四象限只显示实际番茄数，统计折算保持不变。
- 保留旧版待同步请求恢复、在途保护和明确放弃修改，不用旧本机选择覆盖另一台更新的颜色。

## 0.1.0-preview.119

- 今日旅程生活图标再次点击可取消点亮并撤回占时，后续连续估算活动随之前移。
- 去掉预计开始时间说明小字，保留原时间角标与拖动补记。

## 0.1.0-preview.118

- 今日旅程点击吃饭、健身、小憩直接点亮并按30/60/餐后50/单独20分钟占时。
- 生活图标支持拖入历史番茄之间补记、移动；预测顺延，提前开始专注自动收口，真实番茄记录不变。

# Changelog

## 番茄农场 0.1.0-preview.117 (2026-11-03)

- 待整理事项提前加载飞书项目，区分读取中、空目录和失败，可重试后选择真实项目。
- 四象限任务标题或番茄格右键可修改所属项目。保存后回读飞书确认，已有历史番茄保留原分类。

## 番茄农场 0.1.0-preview.116 (2026-10-30)

- 同步小标签显示当前阶段；点击“同步未完成”可查看对应记录、失败步骤及具体错误，不再只显示85%／93%。
- 修复后续记录成功或仅回读云端时，误清仍待同步记录的失败提示。保留原ID、当前计时和5分钟安静窗口，明确手动重试成功后才清除对应错误。
- 不改网络、权限或云端冲突保护；个人待同步记录的具体原因需新版加载后显示，不将诊断显示修复冒称为该记录已恢复。

## 番茄农场 0.1.0-preview.115 (2026-10-28)

- 修复专注锁因两段轮询错位而周期性短暂放行：新版浏览器配套协商独立控制有效期，保持原采集频率与有界失效保护。
- 页面从缓存返回、遮罩节点被页面移除时恢复控制；迟到的旧读取结果不会覆盖新锁定状态。
- 配套升级至1.2.0，权限和扩展ID不变；App内更新配套后，在Edge重新加载扩展并刷新网站生效，旧配套继续兼容并明确提示更新。

## 番茄农场 0.1.0-preview.114 (2026-10-28)

- 同步进度移到专注积累标题右侧，紧凑静默显示，完成立即消失；移除左下浮层、果筐动画和自动同步完成提示。
- 修复失败的颜色修改没有放弃入口，并与普通记录修改明确区分；沿用本机恢复副本和原记录保护。
- 当前专注进行中或暂停时可补记过去的工作，默认截止到当前专注开始时，不打断计时；重叠当前专注的时段保留输入并提示调整。

## 番茄农场 0.1.0-preview.113 (2026-10-28)

- 合并未公开112的每日刷新、午夜旅程、自由拖动和安静5分钟批量同步。
- 失败的记录修改可单独放弃重试；先核对本机恢复副本，保留原专注记录，并显示关联任务便于辨认。不撤回已写入飞书的部分。

## 番茄农场 0.1.0-preview.112（未公开，合并至113）(2026-10-28)

- 跨日08:30先更新今日任务；自动失败5分钟后补试一次，保留明确等待/失败状态。
- 今日旅程收起24点前来不及完成的未开始番茄，保留实际进度、当前计时和原模板。
- 未同步的新任务也可抓标题整组跨象限拖动，收到稳定任务ID后保留安排。
- 本地操作立即保存，最后一次操作后安静5分钟再合并同步；继续操作重置、重启保留截止、手动立即同步。

## 番茄农场 0.1.0-preview.111 (2026-10-27)

- 今日旅程角标只显示小时，精确时间放在悬浮说明；尚未开始的参考点按最新实际进度向后推算，跨午夜标明次日，模板和完成记录不变。

## 番茄农场 0.1.0-preview.110 (2026-10-27)

- 今日旅程已开始阶段的时间角标显示实际专注开始时间，精确到分钟，并跟随记录修正；未开始部分保留预设参考时间，模板不变。
- 补齐最后一段仅一个番茄的终点优先显示。109为未公开复核候选，最终改动合并在110交付。

## 番茄农场 0.1.0-preview.108 (2026-10-27)

- 专注积累记录行悬浮时，在“修改”旁显示与四象限相同的圆形＋，点击给原任务追加一个今日番茄。过去日期的任务也可续做，序号按今天安排；保留原完成记录和当前计时。

## 番茄农场 0.1.0-preview.107 (2026-10-27)

- 番茄月历小格和底部每周合计四舍五入显示整数，避免小数挤占空间；悬浮详情仍保留精确值，原始统计、配色和达标计算不变。

## 番茄农场 0.1.0-preview.106 (2026-10-26)

- 随手记只在番茄计时页提供新增入口，默认收成透明背景、细边框的小按钮；点击后才展开输入条并聚焦。
- 记下成功自动收起，手动收起保留未提交文字。四象限与结束确认页不显示新增输入；已有待整理事项仍可在专注结束后整理，原记录/计时不改。

## 番茄农场 0.1.0-preview.105 (2026-10-26)

- 专注页顶部增加临时事项输入：回车或“记下”先保存一个待整理番茄，不切换当前任务、不增加已完成数；中文输入法选词不会误提交，保存失败保留输入。
- 结束专注后可整理标题、项目、象限及计划番茄数，再走原任务同步与重试。跨日未开始的事项整理到今天；已投入的番茄保留原日期和身份。
- 合并下方未公开104的“切断本次”、同番茄接续及本地更新入口。本机保留同源安装包，按用户要求由用户稍后自行安装，不代关当前App。

## 番茄农场 0.1.0-preview.104（未公开，合并至105）(2026-10-26)

- 结束确认页新增紫色“切断本次”：保存本段时长、不记完成，可先做其他任务，再回到同一个番茄继续剩余时间。未完成chip显示浅底虚线和已投入／剩余；自由番茄增加稳定接续入口，完成后自动收起。
- 同一番茄复用原分钟台账和session ID去重，已同步与待同步片段均不重复统计；例如14分20秒加10分40秒，合计25分钟、1个番茄。
- 设置新增“重启app”；本机已准备新版时显示“重启以加载更新”，先暂停保存当前计时并备份，再用本地安装包更新，无需从GitHub重新下载。远端检查更新继续保留。

## 番茄农场 0.1.0-preview.103 (2026-10-26)

- 科学专注增加可手动开启的每日专注锁：默认12个有效番茄，未达标不能在App内关闭或放宽；B站／小红书遮罩并强制暂停。达标后手动临时放行，默认15分钟，到期恢复，每日额度仍生效。
- 当天目标、额度和放行时长保存冻结；达标后的策略修改次日生效，重启不重置承诺或延长放行。退出App或监测失联仍解除限制，无密码或新常驻服务。
- 提醒间隔支持秒／分钟，最短5秒，兼容旧设置；采集仍约5秒一次，不新增逐秒轮询。
- 浏览器配套1.1.0：App更新后点击“安装／更新浏览器配套”，到Edge重新加载扩展并刷新目标页面；连接新版配套后才可开启每日锁。

## 番茄农场 0.1.0-preview.102 (2026-10-25)

- 冷静期中短暂关闭督促、心跳中断或原生连接重连后，重新启用会恢复原截止时间内的剩余冷静期，不会被同一提醒去重吞掉，也不会重新罚满一次。
- 原截止到点后正常放行，新的提醒仍可再次暂停；切换模式或跨日不继承旧冷静期限，不增加轮询/后台进程。
- 扩展重启先恢复保存的冷静截止时间，再建立连接；避免提前激活标签页导致同一提醒重复处罚。恢复读取失败时保持放行，重新加载扩展后重试。
- 浏览器配套更新至1.0.1：安装本次App更新后，点击科学专注的“安装／更新浏览器配套”，再到Edge扩展管理页重新加载该扩展。

## 番茄农场 0.1.0-preview.100 (2026-10-24)

- 计时中“更换任务”按任务显示，每个任务只出现一次，列表不再重复第几个番茄。选择其他任务时自动关联序号最小的可用番茄，重选当前任务保留正在计时的序号。
- 列表刷新使所选任务失效时禁止确认，保留原计时；稳定ID不同的同名任务仍分开，计时与最终记录继续关联精确planId。

## 番茄农场 0.1.0-preview.93 (2026-10-12)

- 抓住四象限的任务标题即可上下排序、拖到其他象限；本机按来源保存稳定任务ID的看板安排，刷新及重启后保留。原任务详情单击继续可用。
- 手动排序优先于默认科研排序，一组番茄整体移动；已完成记录和当前计时不改，新的专注使用当前看板象限。未同步临时任务待同步后可拖动。
- 科学专注、番茄月历等右栏标题附近略收紧留白，整体列宽比例保持。

## 番茄农场 0.1.0-preview.91 (2026-10-12)

- 科研与周目标的当前数量继承对应目标颜色，保留当前数加粗、目标常规字重。
- 月历周总数与缩小的金番茄并排单行显示，达标周数量使用金色，不再占第二行或遮挡数字；整体栏位比例保持。

## 番茄农场 0.1.0-preview.90 (2026-10-12)

- 修复中文Windows首次安装浏览器配套时，将尚未创建的注册项误报为权限不足的问题；使用内置RegistryKey接口及UTF8结构化结果，支持中文路径。
- 保留真实权限拒绝、其他来源注册拒绝和安装回读校验；无需管理员或扩大权限。仅安装按钮触发检查，监测资源占用保持原样。

## 番茄农场 0.1.0-preview.89 (2026-10-12)

- 科学专注支持时间镜子、暂停、冷静和额度锁定挡，增加原屏幕置顶及配套Edge扩展安装入口；显示真实连接和暂停确认状态。
- 额度用完后继续显示累计与超额秒表、圆环，不停在0分钟；沿原有监测/显示心跳，无逐秒写盘。
- 专注起止调整允许计入新增工作时间，保留明确暂停；数量独立。
- 修改结束时间自动增加新增工作时长，输入中间态不会永久缩短；删去自动调小提示。
- 增加本机当前用户旅程stdio接口：按日期读取、稳定任务ID安排未完成槽位、顺序/休息/参考时间；原子版本与去重回执、保存后回读并刷新原页面。提供Hermes工具包装说明，不修改其运行配置。
- 当日刷新显示“今日 HH:mm已刷新”，科研/周目标强调当前数；月历奖章放在周合计下方避免遮挡。

## 番茄农场 0.1.0-preview.87 (2026-10-10)

- 旅程激活的休息节点改为彩色emoji：🍚吃饭、💤小憩、💪健身、🌙下班；去掉绿色和蓝色底块，未发生保留轮廓。
- 右侧记录按钮始终保留轮廓图标，原位计时、补记、重启恢复及记录操作保持原样。

## 番茄农场 0.1.0-preview.86 (2026-10-10)

- 已记录吃饭、小憩、健身在旅程中明确点亮，已结束绿色、进行中蓝色，ZZZ填实；未来预设仍为灰色轮廓。
- 右侧记录入口保留当天同类完成状态，悬浮查看起止；补记和重启同样恢复点亮，无额外计时器、动画或逐秒写盘。
- 已经过的下班节点再次进入时优先显示进行中蓝色，结束后恢复完成绿色。

## 番茄农场 0.1.0-preview.84 (2026-10-10)

- 今日旅程统一吃饭、小憩、健身三个带边框入口，去/结束菜单、原位正计时与实际记录依序接续。
- 未先开始而直接结束时，按上一事件结束至现在预填休息补记，起止可调；已有计时直接结束，不自动恢复专注。
- 保存保护已有专注/休息时段与番茄数，休息v2兼容读取且保留旧v1原字节，无逐秒写盘或网络请求。

## 番茄农场 0.1.0-preview.83 (2026-10-10)

- 已验收修改默认同步源码并发布App可手动安装的Windows更新，仍允许明确只推源码或暂不发布。
- 今日旅程右侧碗/ZZZ记录实际起止并原位正计时，下一事件或开始/继续专注自动收口。
- 同类预设依序替代，按实际完成数量插入，保留未完成轮廓与未来休息；本地按来源隔离，无逐秒写盘或网络请求。

- 补记按所选起止时段预填时长和默认番茄数，之后独立调数量，不再改动起止时间。
- 每天08:30自动补齐今日番茄，启动/恢复可补当天，忙时等待；原按钮显示实际刷新时间并保留手动刷新。

## 番茄农场 0.1.0-preview.80 (2026-10-08)

- 今日旅程改为概览整列宽的图案横条，吃饭、小憩、健身和月亮穿插番茄之间，参考小时显示为角标；完成颜色复用实际记录。
- 新增可视化多模板编辑和默认安排，内置4/3/3/3/3共16个番茄；新日使用默认，今日/明日可明确应用，保护成果与关联任务。
- 累计进度移至农场标题右侧，恢复100个一段、25个一旗，保持四象限与概览列比例。
- 提醒增加蓝色描边，当前旅程有健身节点时增加“去健身”，暂停并保存休息节点后确认提醒；不增加计时器或后台进程。

## 番茄农场 0.1.0-preview.78 (2026-10-08)

- 概览新增今日/明日预设旅程，每个轮廓可分别关联任务，未完成轮廓跨段拖动调整，已确认番茄填色。
- 旅程复用原计时器与完成记录，次日解析当天任务；休息手动接续，数量与休息名称可设置，不绑定钟点或阶段鼓励。
- 旅程与今日番茄卡片同宽，保持原四象限/概览列比例；旗路每50个番茄一段。
- 预设本地按日期与来源保存，不新增计时循环或进程；科学专注自设监督策略保持原值。
- 无人值守桌面测试统一静音，正常使用的提示音设置保持不变；77仅本地中间构建，未发布。

## 番茄农场 0.1.0-preview.76 (2026-10-08)

- 科学休息更名科学专注，两站累计显示小时、分钟、秒；有效站点信号下本地秒钟推进，心跳记录随后校准。
- 状态点悬浮显示检测详情、最近核对时刻和监测运行时间；断连或切到其他应用停止估算。
- 复用单一采集循环，每5秒查询近期记录、30秒全日校准；不新增采集进程，不每秒请求或写盘。
- 今日半小时专注热力默认显示8–24点，滚动可看凌晨；缩短月历卡片，为专注积累留出空间，保持原列宽比例。

## 番茄农场 0.1.0-preview.75 (2026-10-08)

- Windows农场启动时检查本机ActivityWatch；未运行时启动标准路径已安装的官方托盘管理器，已有服务或启动器不重复启动。
- 科学休息标题旁加入刷新按钮，重新读取当前日与统计、发现采集器；异常保留最后总量并显示原因。
- 一并交付下述概览精简和今日半小时热力；保持原四象限和概览列宽比例。

## 番茄农场 0.1.0-preview.74 (本地中间构建，随75交付)

- 概览隐藏总番茄和总专注时长卡片，保留今日两项统计；监控状态点移到摸鱼额度圈左上角，悬浮可查看状态。
- 番茄月历移除假日说明行，并在同一卡片右侧加入今日全天半小时专注热力，悬浮显示时间段和分摊番茄数。
- 月历主体左对齐，保持四象限与概览列宽比例和既有督促策略。

## 番茄农场 0.1.0-preview.73 (2026-10-07)

- 科学休息改用独立桌面置顶提醒，农场隐藏或最小化时也能显示在浏览器前方，保留标题、一行说明和两个按钮。
- “去睡觉”继续暂停已有专注，“开始下一个番茄”返回或恢复原番茄；提醒结束、采集中断或关闭督促后销毁小窗，主农场不被永久置顶。
- 提醒自身采用独立内存会话，异常退出时清理空白置顶窗；后续健康采集可重新显示，不影响农场计时。

## 番茄农场 0.1.0-preview.71 (2026-10-07)

- 当天完成12番茄前，B站＋小红书每累计观看5分钟提醒；完成12个后额度内停止早期督促，超额当即提醒并继续按5分钟步进。
- 科学休息增加“设置策略”：每日番茄目标、浏览提醒间隔和每日摸鱼额度都可自行设置，默认12个、5分钟和60分钟；目标设0可只按额度督促。
- 保存后立即生效、重启保留，不补弹历史提醒；复用已确认番茄记录，处理目标切换、旧账本迁移与重启去重，两个提醒条件同时命中仅弹一条。

## 番茄农场 0.1.0-preview.70 (2026-10-07)

- 正式发布“科学休息”：月历上方的每日摸鱼额度圆环、B站/小红书累计时间，以及原位切换的浏览时段统计。
- 默认共享60分钟额度、督促开启；超额后每新增5分钟浏览提醒去睡觉或回到已有番茄。
- 通过本机ActivityWatch官方API读取前台浏览记录，处理可听音频、空闲、重叠、跨午夜和断连；保存失败暂停督促，避免重复弹窗。
- 明确“推送”默认完成源码同步、Windows更新发布和客户端可检测验收；“只推源码”仍可单独指定。

# 0.1.0-preview.69 (local test build)

- Add the compact “科学休息” card above the calendar, with a shared daily Bilibili/Xiaohongshu quota ring and in-place hourly statistics.
- Read the existing local ActivityWatch API using URL, foreground and AFK/audio records; retain previous totals on disconnection.
- Enable reminders by default after each additional five minutes over quota; pause for sleep or return to the existing pomodoro without duplicate timers.
- Persist settings and consumed reminder thresholds locally; no browser history upload or ActivityWatch modification.

## 番茄农场 0.1.0-preview.68 (2026-10-03)

- 补记分类菜单和已选分类显示对应色点，与专注积累使用相同六种颜色；支持鼠标、键盘和窄屏浮动菜单。
- 取消农田下方常驻伙伴横栏；点击稻草人打开浮动聊天气泡与随手记，点击外部或 Escape 收起，保留草稿，不挤动农田。
- 08:00–09:30 早安、22点收尾、23点睡眠提醒，每日每个时段最多一次，30秒后自动收起；无额外声音，假日和休息引导优先。
- 当天同连接的新澄留言读回后短暂提示，同一UUID不重复弹出；返回App可只读刷新，不轮询或重放失败上传。仍为预留接口，未接入真实澄服务。

## 番茄农场 0.1.0-preview.67 (2026-10-03)

- 补记可选择番茄分类；科研周目标在前且保持红色，总周目标改为金色。
- 月历和统计标记已核对的 2026 年官方放假/调休。假日工作给温和鼓励，没有番茄也可安心休息。
- 统计区分 08:00–09:30 晨间和 23:30–08:00 休息时段；按实际专注分段计算并排除暂停，不额外奖励熬夜。
- 成果同步显示真实阶段进度；成功核对后播放收篮动画，失败保留本机记录，可重试且不挡住继续专注。
- 稻草人增加季节、节日和日夜变化，提供开工/睡眠引导与随手记。日记先保存在本机，再同步同一个飞书 Base 的“农场日记”表。
- 预留澄的纯文本留言接口；尚未接入澄服务或外部 AI。日记重试保留同一 UUID，切换计时界面也不会丢失迟到的回执。

## 番茄农场 0.1.0-preview.66 (2026-10-02)

- 减少番茄先在本机生效，可连续点击和跨任务操作，后台逐条同步；断网、重启或响应丢失后仍只处理原先指定的番茄。
- 已完成、计时中或有专注数据的番茄保持保护，后台同步不挡住其他番茄开始专注。
- 四象限新增任务可选择飞书已有项目；本地立即使用对应颜色，随后自动写入「所属项目」关联。

## 番茄农场 0.1.0-preview.65 (2026-10-01)

- 暂停专注时，「继续」改为主题蓝色主按钮，「结束」退为描边按钮；完整计时窗与紧凑小窗一致。
- 计时中仍保持「暂停」描边、「结束」主按钮，结束二次确认维持原有提示。

## 番茄农场 0.1.0-preview.64 (2026-09-27)

- 科研任务仅保留浅红底，去掉科研文字标识与左侧强调线。
- 移除农场顶部科研红番茄数量；科研优先排序、周目标、统计与红果效果保持。

## 番茄农场 0.1.0-preview.63 (2026-09-27)

- 新增科研周目标，默认40个，悬浮或点击调整本周；总周目标独立保留。
- 统计新增最近8周科研收获、目标参考线、投入天数与专注时长，可切换科研时长趋势。
- 科研任务在各自象限内稳定优先，增加科研标识、浅底与侧边强调。
- 农场显示本周科研红番茄数量，科研果实适度放大并描边突出；达标显示完成标识。

## 番茄农场 0.1.0-preview.62 (2026-09-27)

- 修复小屏补记与修改表单底部被裁切：编辑时右栏可整体滚动，保存、取消和感受选择可达。
- 打开表单自动带入视野，结束编辑恢复原有历史列表与布局。

## 番茄农场 0.1.0-preview.61 (2026-09-27)

- 历史专注折叠卡只显示当日主题，移除“当日复盘”标题及长篇进展正文。
- 主题采用柔和深蓝灰文字与更舒适的行距，卡片更紧凑；日期、成果统计和查看明细保留。

## 番茄农场 0.1.0-preview.60 (2026-09-26)

- 编辑结束时间时，自动缩减超过有效时间窗口的专注时长，保留手动确认的番茄数。
- 显示扣除暂停后的可计入上限，支持小数分钟微调；延长结束时间不会自动增加专注时长。
- 修正输入后清除旧校验提示，沿用原有记录纠正与同步流程。

## 番茄农场 0.1.0-preview.36 (2026-09-17)

- Read optional task details from the linked Feishu task table (`详细`, with `详情` fallback).
- Click a board title to inspect details without changing selection or layout; click outside or press Escape to dismiss.
- Show multiline details below the active focus title; preserve details in the task cache and current session across restart.
- Retain existing timing, completion, history accounting and synchronization behavior.

## [1.11.0](https://github.com/zidoro/pomatez/compare/v1.10.0...v1.11.0) (2026-05-19)


### Features ✨

* add translation support ([8f24913](https://github.com/zidoro/pomatez/commit/8f2491336e0636519e589ae31c9adc797427d73c))
* **electron:** improve native title bar toggle behavior ([680ccd6](https://github.com/zidoro/pomatez/commit/680ccd69c283809df34c039ea44d5f218d5cc458))
* update tauri & electron ([ce3639c](https://github.com/zidoro/pomatez/commit/ce3639c461fc8c61301a3caccd258f29e66ee29f))


### Bug Fixes 🐛

* **tauri:** add webkit flag to set on linux to stop crashes on wayland ([1cf6173](https://github.com/zidoro/pomatez/commit/1cf6173a4abefc8d4abcff2e555c6f988220cf19))
* **tauri:** dragging on mac after tauri update ([709a83e](https://github.com/zidoro/pomatez/commit/709a83e770543f9fb672b26d75d5a45d53715d96))
* **tauri:** dragging on mac after tauri update ([30eaf22](https://github.com/zidoro/pomatez/commit/30eaf2236b2ad7046c4cd2de946fa1d99ec0ff90))
* **tauri:** on mac hide the native checkmarks ([3cf59ff](https://github.com/zidoro/pomatez/commit/3cf59ffd3a6f3514a027980aba5245d42cdd354d))

## [1.10.0](https://github.com/zidoro/pomatez/compare/v1.9.0...v1.10.0) (2025-12-23)


### Features ✨

* **electron:** add close confirmation during sessions for the tray context menu ([5015a50](https://github.com/zidoro/pomatez/commit/5015a50fee15ea70afcfafc1d527e190dd7e2c52))

## [1.9.0](https://github.com/zidoro/pomatez/compare/v1.8.0...v1.9.0) (2025-11-09)


### Features ✨

* **electron:** Discord Rich Presence ([#700](https://github.com/zidoro/pomatez/issues/700)) ([de82067](https://github.com/zidoro/pomatez/commit/de82067f7090812fae149eaf50d477ddb6c9994d))


### Bug Fixes 🐛

* **electron:** discord rpc not initialising on start ([#717](https://github.com/zidoro/pomatez/issues/717)) ([df4e2b4](https://github.com/zidoro/pomatez/commit/df4e2b47619805b4e649328a3bb4dfbe6dad0285))

## [1.8.0](https://github.com/zidoro/pomatez/compare/v1.7.2...v1.8.0) (2025-05-26)


### Features ✨

* add setting to follow the system theme ([#690](https://github.com/zidoro/pomatez/issues/690)) ([96b2318](https://github.com/zidoro/pomatez/commit/96b2318f881ab753d6ba6024c31e6b809ddc42db))

## [1.7.2](https://github.com/zidoro/pomatez/compare/v1.7.1...v1.7.2) (2024-08-30)


### Bug Fixes 🐛

* react warning that was blocking the previous release ([#666](https://github.com/zidoro/pomatez/issues/666)) ([c2f0861](https://github.com/zidoro/pomatez/commit/c2f0861f3400f028fe6c767b1af6d33da60edd92))

## [1.7.1](https://github.com/zidoro/pomatez/compare/v1.7.0...v1.7.1) (2024-08-30)


### Bug Fixes 🐛

* add extra logic to keep track of time accurately when in the background ([#664](https://github.com/zidoro/pomatez/issues/664)) ([5276215](https://github.com/zidoro/pomatez/commit/52762152aa5b4a5eee0b679342966df14b04339f)), closes [#608](https://github.com/zidoro/pomatez/issues/608)

## [1.7.0](https://github.com/zidoro/pomatez/compare/v1.6.4...v1.7.0) (2024-07-25)


### Features ✨

* allow user to input shortcuts in the Shortcut component (requires backend changes) ([#523](https://github.com/zidoro/pomatez/issues/523)) ([47ecece](https://github.com/zidoro/pomatez/commit/47ececea7ae9c929215e064272ef4e57004d615e))
* hide preview button when the text in not being edited ([#657](https://github.com/zidoro/pomatez/issues/657)) ([b1ed5af](https://github.com/zidoro/pomatez/commit/b1ed5af1ec9012a3b14a762bcc1658d7d9dee0f4))


### Bug Fixes 🐛

* add word wrapping for card titles ([#637](https://github.com/zidoro/pomatez/issues/637)) ([a63a21e](https://github.com/zidoro/pomatez/commit/a63a21ec3e98f433ad8e18e1425f731cd922fc0d))
* typo with "stay focused" ([9c5cbd6](https://github.com/zidoro/pomatez/commit/9c5cbd616d4e6a063ae293acaec951da7e6d09f2))


### Reverts ⏪️

* remove google analytics in the app ([#610](https://github.com/zidoro/pomatez/issues/610)) ([95dae58](https://github.com/zidoro/pomatez/commit/95dae58e67f449a161dbd5e86daffe447ef3883d)), closes [#609](https://github.com/zidoro/pomatez/issues/609)

## [1.6.4](https://github.com/zidoro/pomatez/compare/v1.6.3...v1.6.4) (2023-12-16)

### Bug Fixes 🐛

- electron and tauri signing (release 1.6.3 was skipped) ([6442717](https://github.com/zidoro/pomatez/commit/64427172d5721f9384d0d7f5ebf26c8130938812))

## [1.6.3](https://github.com/zidoro/pomatez/compare/v1.6.2...v1.6.3) (2023-12-16)

### Bug Fixes 🐛

- mac signing for electron and tauri ([2c542fe](https://github.com/zidoro/pomatez/commit/2c542feec3f243847dd685913d093f2a48395b00))

## [1.6.2](https://github.com/zidoro/pomatez/compare/v1.6.1...v1.6.2) (2023-12-12)

### Bug Fixes 🐛

- winget release fix ([8759751](https://github.com/zidoro/pomatez/commit/875975112d282572f08d848047fe577a12db0401))

## [1.6.1](https://github.com/zidoro/pomatez/compare/v1.6.0...v1.6.1) (2023-11-23)

### Bug Fixes 🐛

- release issue (didn't release to homebrew or winget) ([fe854b0](https://github.com/zidoro/pomatez/commit/fe854b040446afa169478359413b4937ffdc75ae))

## [1.6.0](https://github.com/zidoro/pomatez/compare/v1.5.0...v1.6.0) (2023-11-23)

### Features ✨

- shortcuts for adding new cards with `Enter` & `Ctrl+Enter` ([a73fca7](https://github.com/zidoro/pomatez/commit/a73fca70847836bf7b96bdef54e67023813bda29))

### Bug Fixes 🐛

- electron open at login notification showed up on every start up ([654c4db](https://github.com/zidoro/pomatez/commit/654c4dbbeaaa07c69bade454855ab96259d17516))
- **tauri:** avoid setting open at login if already set ([1e836ee](https://github.com/zidoro/pomatez/commit/1e836ee7f8d4670208e276912faf5c7d1fc1ad0f))
- **website:** wrong download link for macOS apple silicon installer ([476b232](https://github.com/zidoro/pomatez/commit/476b232615b257e04c9f9065e435b26860b2995a))

## [1.5.0](https://github.com/zidoro/pomatez/compare/v1.4.2...v1.5.0) (2023-11-17)

### Features ✨

- add a link to our community discord ([8b2802f](https://github.com/zidoro/pomatez/commit/8b2802f61f7e8004260a27090ad4c768a0a4185f))

### Bug Fixes 🐛

- **tauri:** check autostart status to prevent error with `@tauri-apps/plugin-autostart` on Windows ([de4f8b9](https://github.com/zidoro/pomatez/commit/de4f8b9441b7a8e9d8f1225285e43fd0cb3c8e62))
- **tauri:** github link opens in app ([09e5ae3](https://github.com/zidoro/pomatez/commit/09e5ae39436ffe95b032df12e6c6752cfa704ab1))
- **tauri:** high dpi screen scaling ([a9ff671](https://github.com/zidoro/pomatez/commit/a9ff6713054ac00692844c6f264c35ca896a80a7))

## [1.4.2](https://github.com/zidoro/pomatez/compare/v1.4.1...v1.4.2) (2023-11-12)

### Bug Fixes 🐛

- **tauri:** mac ipc added to connect-src CSP ([b535250](https://github.com/zidoro/pomatez/commit/b535250f5ae720cc75ad50badee381ee7d5a4c47))

## [1.4.1](https://github.com/zidoro/pomatez/compare/v1.4.0...v1.4.1) (2023-11-12)

### Bug Fixes 🐛

- **tauri:** links now open in the default browser ([901b824](https://github.com/zidoro/pomatez/commit/901b82481eab8da6e5aade01a97874e52a1905c4))

## [1.4.0](https://github.com/zidoro/pomatez/compare/v1.3.1...v1.4.0) (2023-11-12)

### Features ✨

- add base tauri app ([8b91a3f](https://github.com/zidoro/pomatez/commit/8b91a3f898efa8f1775eb83b937f379a56d9c4da))
- make tauri version draggable ([6202477](https://github.com/zidoro/pomatez/commit/620247715b3fb0e21c0a68b4fd77470f30f60391))
- restructure connector in a way that allows easy switching out for platforms ([ce368dd](https://github.com/zidoro/pomatez/commit/ce368dd03b7edf3129acedbae1acabad059c2d67))
- **tauri:** add base connector with placeholders for logging ([a989379](https://github.com/zidoro/pomatez/commit/a989379a57c66078409169d325c61860b109c8fe))
- **tauri:** add closing logic ([5b7c749](https://github.com/zidoro/pomatez/commit/5b7c74958b216424ccb922a5e7c49df271d0f912))
- **tauri:** add easy command interface for frontend -&gt; backend ([4483005](https://github.com/zidoro/pomatez/commit/44830057ee8a4a70c68677becab8a467c742d102))
- **tauri:** add global show and hide shortcuts as well as block reload ([ef17d00](https://github.com/zidoro/pomatez/commit/ef17d00c5ee5fc46fef7c409734b6524edc7acdb))
- **tauri:** add tray icon updating and a number of other commands ([61d3e2c](https://github.com/zidoro/pomatez/commit/61d3e2c00fb6c9e1a617802c7f6f283eb5793163))
- **tauri:** added connection hooks for all of the base tauri commands ([9ad7edc](https://github.com/zidoro/pomatez/commit/9ad7edcd3d6c3e212c4273e26d6ce2df8843a0dc))
- **tauri:** always on top command ([702f419](https://github.com/zidoro/pomatez/commit/702f4198548b0a2ba21cf1418f5849c969ff6cfb))
- **tauri:** auto updater ([02c6d00](https://github.com/zidoro/pomatez/commit/02c6d00e38c2eeb6ce3883709ae1b97b426ebf4d))
- **tauri:** compact mode resizing ([dc63f31](https://github.com/zidoro/pomatez/commit/dc63f31a3402aaa9b8ded51f6f804bf3607a8ae2))
- **tauri:** debug menu in dev mode ([c5289b9](https://github.com/zidoro/pomatez/commit/c5289b9c905e40e4d6dea9912d8f9f666fba977c))
- **tauri:** full screen mode ([d59ca69](https://github.com/zidoro/pomatez/commit/d59ca6946057360cb49427aba3584775c2c69e18))
- **tauri:** improve installer ([f9c8eb2](https://github.com/zidoro/pomatez/commit/f9c8eb283020f269928d4b65e72a39aa80ff0d4c))
- **tauri:** pass the data from the frontend into the commands ([58553d8](https://github.com/zidoro/pomatez/commit/58553d8d9072de3e6d461942799b322b4bbbb3ce))
- **tauri:** updater window ([2dfc795](https://github.com/zidoro/pomatez/commit/2dfc7952a1b46ff970a9020217e1211a6c210b2e))

### Bug Fixes 🐛

- changing time configuration with keyboard did not work - [#402](https://github.com/zidoro/pomatez/issues/402) ([#489](https://github.com/zidoro/pomatez/issues/489)) ([b9b5248](https://github.com/zidoro/pomatez/commit/b9b524863d50905a756bbb1428fd87ed7f7c73e7))
- **tauri:** allow context menu on list titles ([a2ae285](https://github.com/zidoro/pomatez/commit/a2ae28569ea11074bc3413bda3f0085b39f7b369))
- **tauri:** catch audio playing errors gracefully ([f4f3274](https://github.com/zidoro/pomatez/commit/f4f3274881d1bbd40eea38bff72466dd25dbb18e))
- **tauri:** fullscreen break being resizeable ([aec8c3a](https://github.com/zidoro/pomatez/commit/aec8c3a73cf260192d1d4a33dc4071d7b592ba59))
- **tauri:** update to tauri v2 (fixes audio) ([231a379](https://github.com/zidoro/pomatez/commit/231a37903c7ff36b15025be98eaad7db1782446d))

## [1.3.1](https://github.com/zidoro/pomatez/compare/v1.3.0...v1.3.1) (2023-10-19)

### Bug Fixes 🐛

- javascript error on launch ([#414](https://github.com/zidoro/pomatez/issues/414)) ([c6c18fb](https://github.com/zidoro/pomatez/commit/c6c18fb47b424be62a9b91ed64c7c95e8eaa41a3))
- **lang:** Switch "released notes" with "release notes" ([#439](https://github.com/zidoro/pomatez/issues/439)) ([d9a3afa](https://github.com/zidoro/pomatez/commit/d9a3afa11f828084483c1d1e3693ff9b0dc1c8e1))
- toast notification ([#382](https://github.com/zidoro/pomatez/issues/382)) ([25403d7](https://github.com/zidoro/pomatez/commit/25403d742d83d0d3654418a43bc5efe8316dc019))

## [1.3.0](https://github.com/zidoro/pomatez/compare/v1.2.3...v1.3.0) (2023-09-26)

### Features ✨

- add support for open at login in the settings tab ([f57e133](https://github.com/zidoro/pomatez/commit/f57e1335d59938d95c6de4455b96aafcc8a878a2))
- increase maximum focus time to 2 hours ([#383](https://github.com/zidoro/pomatez/issues/383)) ([3fc1493](https://github.com/zidoro/pomatez/commit/3fc14937ee4b08e74390fbd36eb115278f55f179))

### Bug Fixes 🐛

- compact mode layout broke with 120 minutes max timer config ([#393](https://github.com/zidoro/pomatez/issues/393)) ([c8c3c66](https://github.com/zidoro/pomatez/commit/c8c3c66460116aefe8a172b4237fa08b52583ffc))
- disable dragging for navigation links ([#387](https://github.com/zidoro/pomatez/issues/387)) ([a5b147f](https://github.com/zidoro/pomatez/commit/a5b147fbac812b2be6e92ce218841bfebe29d790))
- fix security issues ([bcbd65f](https://github.com/zidoro/pomatez/commit/bcbd65fa18d5f5531b20ab2ee0462b03ec766b5c)), closes [#407](https://github.com/zidoro/pomatez/issues/407)
- notification type selection issue in settings ([04ddca1](https://github.com/zidoro/pomatez/commit/04ddca16023bfea1b6496d41769ee7715700354d))

## [1.2.3](https://github.com/zidoro/pomatez/compare/v1.2.2...v1.2.3) (2023-05-03)

### Bug Fixes 🐛

- **app/renderer:** fix linter warnings that causes CI test build failing ([26edd59](https://github.com/zidoro/pomatez/commit/26edd59b26155954208fafc0dc3d933501c11bc9))
- Set Application Menu to Fix Mac Shortcuts ([0e6d47f](https://github.com/zidoro/pomatez/commit/0e6d47f0eb166256f914494518b4ea9e63160c06))

## [1.2.2](https://github.com/zidoro/pomatez/compare/v1.2.1...v1.2.2) (2022-12-21)

### Bug Fixes 🐛

- missing app icon ([c0617bd](https://github.com/zidoro/pomatez/commit/c0617bdee55923aad9da4fc09e1238c966f77958))

## [1.2.1](https://github.com/zidoro/pomatez/compare/v1.2.1...v1.2.1) (2022-12-20)

### Changes to Existing Features 🔧

- increase max rounds to 10 ([#241](https://github.com/zidoro/pomatez/issues/241)) ([270701d](https://github.com/zidoro/pomatez/commit/270701db906ca314a552c8ea629f6ce083424cd8))

### Miscellaneous Chores

- this is just to try and trigger the right release version ([2f6fb49](https://github.com/zidoro/pomatez/commit/2f6fb49c77694d99cdb0e26a5765688834841cf6))

### Features ✨

- added compact mode ([#178](https://github.com/zidoro/pomatez/issues/178)) ([c057c11](https://github.com/zidoro/pomatez/commit/c057c11b88122b8bac90867738b1c4319ad7a8ae))
- allow other UI to scale to the new resizeable mode ([dee69fe](https://github.com/zidoro/pomatez/commit/dee69fe70020913f407fd8ae0c06698afa81649d))
- allow the window to be resized and app to scale ([9bd0128](https://github.com/zidoro/pomatez/commit/9bd0128120fccd8e9c6810a50434700f14a4cc17))
- **compact mode:** prevent user from resizing the window ([dd69232](https://github.com/zidoro/pomatez/commit/dd69232cee804ced9a51566512b196a902453bb4))
- **website:** update downloadable installer version ([cd1b1cd](https://github.com/zidoro/pomatez/commit/cd1b1cdaccf0ff8d17a1dcff4cd6d2f8f3536bcc))

### Bug Fixes 🐛

- app icon on mac ([ce12ace](https://github.com/zidoro/pomatez/commit/ce12ace0701f2e4bce298c5b8ae0e9533fb89afd))
- **app:** invalid .desktop category mentioned here [#127](https://github.com/zidoro/pomatez/issues/127) ([534db41](https://github.com/zidoro/pomatez/commit/534db4111b1969cec953e9545c0d3f1d724c13c6))
- **app:** try to fix issue [#106](https://github.com/zidoro/pomatez/issues/106) ([1061494](https://github.com/zidoro/pomatez/commit/1061494f96dff436564001ae49aac8153687176b))
- broken styles during compact mode ([b142a47](https://github.com/zidoro/pomatez/commit/b142a47ade65196be406bf78529ce10f723ca012))
- bump version for main package.json (was resulting in wrong release version) ([c1530ce](https://github.com/zidoro/pomatez/commit/c1530ce20b3e340237c6857a6eac4eba0aead6e9))
- center add card element creating started ([6d4ce16](https://github.com/zidoro/pomatez/commit/6d4ce16f7160dfd2240d58703c5a37d472d9e34e))
- change help links cursor to pointer ([930e79a](https://github.com/zidoro/pomatez/commit/930e79aad7fa2fec154a8565c8570499f7b51cf4)), closes [#167](https://github.com/zidoro/pomatez/issues/167)
- don't close cards when clicking as its easy to lose info ([8394249](https://github.com/zidoro/pomatez/commit/839424935bdb74446d11c0c11fabba399146b41f))
- drag logic for logo on title bar ([460090b](https://github.com/zidoro/pomatez/commit/460090b8f015c696fe6cffa6823fffd322ae9a5a))
- exiting fullscreen error on linux ([a08ec7a](https://github.com/zidoro/pomatez/commit/a08ec7abca7eaba3ed7eeb1bf3e1f5d9ebb5c47a))
- explicitly define security policy to stop electron complaining ([d19fead](https://github.com/zidoro/pomatez/commit/d19fead0fde4a778afcbb62e92f38544ff01b175))
- flag extra files for version bumps ([a9b2a31](https://github.com/zidoro/pomatez/commit/a9b2a319f20563b15325a734e3fa167faab81dc2))
- fullscreen break escape key issue ([b4affbb](https://github.com/zidoro/pomatez/commit/b4affbb3d70421be5383669afd9337c44d763a72))
- lower electron version as bumping causes release build failures ([dff7116](https://github.com/zidoro/pomatez/commit/dff7116286907b0d80e397661c907856a78ff897))
- lower uuid version to fix lib export issue ([fd30315](https://github.com/zidoro/pomatez/commit/fd303150b853964e2a4bd425f0104804dc4b5866))
- mac fullscreen break ([42dd82d](https://github.com/zidoro/pomatez/commit/42dd82d3d37cd71e6e4ff63aafaea39427a6fe1a))
- make tasks not edit when clicking contained links ([7b4de89](https://github.com/zidoro/pomatez/commit/7b4de89bab6421561bba63fa146dcfd3fdc2a49f))
- make the settings menu vertically resize ([eec4ef0](https://github.com/zidoro/pomatez/commit/eec4ef0372e1979a856832ce3c0333dbb2c5bc1b))
- min size not respected when coming out of compact mode ([1d3171f](https://github.com/zidoro/pomatez/commit/1d3171f24b216892fe08da3b266f96948dc5588a))
- range slider visual bug on window resized ([365fda3](https://github.com/zidoro/pomatez/commit/365fda3e8d116a22c301142dabbd48e6e5ffed26))
- re-enable resizeable as it may be causing issues on ubuntu ([e7befeb](https://github.com/zidoro/pomatez/commit/e7befeb933119ae616d7a93de22267f98f645d31))
- styling issues with compact mode + fullscreen ([3cb1725](https://github.com/zidoro/pomatez/commit/3cb1725f201f38fd0b37fe10fed75d5c1e829a92))
- task links not opening in new windows ([a32807f](https://github.com/zidoro/pomatez/commit/a32807f757315606b3c2c2048f3d85f8a794ad8b))
- timer task preview size ([5ed1275](https://github.com/zidoro/pomatez/commit/5ed12752f8de3a30694582ea6a24d138b1e721d5))
- update to electron 18 to avoid gpu issues on certain linux distros ([bcd4755](https://github.com/zidoro/pomatez/commit/bcd475596c689b7d13fd179a54373a1ca3c5ae24))
- **website:** force render on client-side ([#206](https://github.com/zidoro/pomatez/issues/206)) ([fb9f111](https://github.com/zidoro/pomatez/commit/fb9f111b65737fc5d6f317704618df819d8cc7f3))
- **website:** remove canonical link as because it's unnecessary ([a4cd6ba](https://github.com/zidoro/pomatez/commit/a4cd6babcc9ece0854a60423857f1155ba500c0b))
- **website:** remove the clean script on predeploy ([065a0a6](https://github.com/zidoro/pomatez/commit/065a0a695f6641da731ded84c45dfcb39a54bb5e))
- **website:** scrolling issues ([0649dcf](https://github.com/zidoro/pomatez/commit/0649dcf92cda2f27d948e7755d9dc01925b54ca6))
- window randomly vanishing on mac after minimise ([fbfaca9](https://github.com/zidoro/pomatez/commit/fbfaca95a2788a3e4dc02e5d04fe6b18fe572679))
- windows full screen mode issues ([55344a2](https://github.com/zidoro/pomatez/commit/55344a2c97c7ab064a565cc7973663469aff5ff1))

### [1.2.1](https://github.com/zidoro/pomatez/compare/root-v1.2.0...root-v1.2.1) (2022-04-14)

### Features ✨

- added compact mode ([#178](https://github.com/zidoro/pomatez/issues/178)) ([c057c11](https://github.com/zidoro/pomatez/commit/c057c11b88122b8bac90867738b1c4319ad7a8ae))
- **website:** update downloadable installer version ([cd1b1cd](https://github.com/zidoro/pomatez/commit/cd1b1cdaccf0ff8d17a1dcff4cd6d2f8f3536bcc))

### Changes to Existing Features 🔧

- increase max rounds to 10 ([#241](https://github.com/zidoro/pomatez/issues/241)) ([270701d](https://github.com/zidoro/pomatez/commit/270701db906ca314a552c8ea629f6ce083424cd8))

### Bug Fixes 🐛

- **app:** invalid .desktop category mentioned here [#127](https://github.com/zidoro/pomatez/issues/127) ([534db41](https://github.com/zidoro/pomatez/commit/534db4111b1969cec953e9545c0d3f1d724c13c6))
- **app:** try to fix issue [#106](https://github.com/zidoro/pomatez/issues/106) ([1061494](https://github.com/zidoro/pomatez/commit/1061494f96dff436564001ae49aac8153687176b))
- bump version for main package.json (was resulting in wrong release version) ([c1530ce](https://github.com/zidoro/pomatez/commit/c1530ce20b3e340237c6857a6eac4eba0aead6e9))
- change help links cursor to pointer ([930e79a](https://github.com/zidoro/pomatez/commit/930e79aad7fa2fec154a8565c8570499f7b51cf4)), closes [#167](https://github.com/zidoro/pomatez/issues/167)
- flag extra files for version bumps ([a9b2a31](https://github.com/zidoro/pomatez/commit/a9b2a319f20563b15325a734e3fa167faab81dc2))
- lower electron version as bumping causes release build failures ([dff7116](https://github.com/zidoro/pomatez/commit/dff7116286907b0d80e397661c907856a78ff897))
- **website:** force render on client-side ([#206](https://github.com/zidoro/pomatez/issues/206)) ([fb9f111](https://github.com/zidoro/pomatez/commit/fb9f111b65737fc5d6f317704618df819d8cc7f3))
- **website:** remove canonical link as because it's unnecessary ([a4cd6ba](https://github.com/zidoro/pomatez/commit/a4cd6babcc9ece0854a60423857f1155ba500c0b))
- **website:** remove the clean script on predeploy ([065a0a6](https://github.com/zidoro/pomatez/commit/065a0a695f6641da731ded84c45dfcb39a54bb5e))
- **website:** scrolling issues ([0649dcf](https://github.com/zidoro/pomatez/commit/0649dcf92cda2f27d948e7755d9dc01925b54ca6))

### Miscellaneous Chores

- this is just to try and trigger the right release version ([2f6fb49](https://github.com/zidoro/pomatez/commit/2f6fb49c77694d99cdb0e26a5765688834841cf6))

## [1.2.0](https://github.com/zidoro/pomatez/compare/root-v1.1.0...root-v1.2.0) (2022-04-11)

### Features ✨

- added compact mode ([#178](https://github.com/zidoro/pomatez/issues/178)) ([c057c11](https://github.com/zidoro/pomatez/commit/c057c11b88122b8bac90867738b1c4319ad7a8ae))
- **website:** update downloadable installer version ([cd1b1cd](https://github.com/zidoro/pomatez/commit/cd1b1cdaccf0ff8d17a1dcff4cd6d2f8f3536bcc))

### Bug Fixes 🐛

- **app:** invalid .desktop category mentioned here [#127](https://github.com/zidoro/pomatez/issues/127) ([534db41](https://github.com/zidoro/pomatez/commit/534db4111b1969cec953e9545c0d3f1d724c13c6))
- **app:** try to fix issue [#106](https://github.com/zidoro/pomatez/issues/106) ([1061494](https://github.com/zidoro/pomatez/commit/1061494f96dff436564001ae49aac8153687176b))
- change help links cursor to pointer ([930e79a](https://github.com/zidoro/pomatez/commit/930e79aad7fa2fec154a8565c8570499f7b51cf4)), closes [#167](https://github.com/zidoro/pomatez/issues/167)
- **website:** force render on client-side ([#206](https://github.com/zidoro/pomatez/issues/206)) ([fb9f111](https://github.com/zidoro/pomatez/commit/fb9f111b65737fc5d6f317704618df819d8cc7f3))
- **website:** remove canonical link as because it's unnecessary ([a4cd6ba](https://github.com/zidoro/pomatez/commit/a4cd6babcc9ece0854a60423857f1155ba500c0b))
- **website:** remove the clean script on predeploy ([065a0a6](https://github.com/zidoro/pomatez/commit/065a0a695f6641da731ded84c45dfcb39a54bb5e))
- **website:** scrolling issues ([0649dcf](https://github.com/zidoro/pomatez/commit/0649dcf92cda2f27d948e7755d9dc01925b54ca6))

### Changes to Existing Features 🔧

- increase max rounds to 10 ([#241](https://github.com/zidoro/pomatez/issues/241)) ([270701d](https://github.com/zidoro/pomatez/commit/270701db906ca314a552c8ea629f6ce083424cd8))
