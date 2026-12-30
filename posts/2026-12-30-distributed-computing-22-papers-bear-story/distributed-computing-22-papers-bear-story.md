---
title: "分布式计算 22 篇论文：小熊宇宙大白话全集（含专有名词对照）"
date: "2026-12-30"
tags: ["分布式计算", "AI Infra", "LLM", "论文解读"]
---

> **阅读指南**：把枯燥的分布式系统、大模型推理和 AI 芯片全变成“小熊王国”的日常故事！每篇故事都保留了考试必备的**英文/中文专有名词**，方便你一边笑一边把概念对号入座，最后附带一句**考前秒记口诀**。

**这份笔记覆盖什么**：四幕 22 篇——经典分布式计算与存储（1–3）、高性能数据中心 RPC（4–9）、LLM 推理与范式（10–14）、AI 加速器与超节点（15–22）。每篇开头标注论文出处，文末附「22 篇论文速查表」和「专有名词对照表」，考前可以只翻这两个附录。

---

## 第一幕：小熊王国的大仓库与记账本（经典分布式计算与存储，文献 1–3）

### 文献 1：MapReduce — 🐻🍎 小熊果园数苹果大赛

> **论文**：Jeffrey Dean, Sanjay Ghemawat. *MapReduce: Simplified Data Processing on Large Clusters*. OSDI 2004. [USENIX](https://www.usenix.org/legacy/events/osdi04/tech/dean.html)


**以前为啥乱套？**  
秋天果园里堆了几亿个苹果，以前小熊们光吵“谁数哪筐（**并行化**）、搬筐走哪条路（**数据分布**）、谁快谁慢（**负载均衡**）、有只熊半路摔晕了咋办（**容错**）”，根本没空真正数苹果！

**村长熊的“两步偷懒大法”：**  
村长（**Master**）把果山切成一堆 16–64MB 的小果筐（**Splits**），告诉程序员小熊：你只管写好“拆筐数数（**Map**）”和“按颜色合账（**Reduce**）”两张纸条，剩下脏活我全包！

- **就近干活（局部性优化 Locality）**：果筐原本按 3 份存在不同树底下（**GFS** 副本），村长优先派**果筐就在脚边**的小熊去数，不行再派同一片树林（**同一交换机**）的熊，省得满村搬果子。
- **先凑小总数，就地放脚边**：采摘熊（**Map Worker**）数完后，如果满足交换律和结合律，先在筐边顺手合个小总数（**Combiner**，大幅省路费），再按颜色（`hash(key) mod R`）分堆放进**自己脚边的本地磁盘**（不放远程 GFS，省得写 3 份把路堵死）。
- **跑腿汇总（Shuffle & Reduce）**：汇总熊（**Reduce Worker**）拿到村长发的小纸条，亲自跑去各家脚边把对应颜色的果子抱回来（**RPC 远程拉取**）、排好队（超内存就用**外部排序**），算完总账写进村里大仓库（**GFS**）。
- **摔倒了咋办（不对称容错 + 原子提交）**：
  - 采摘熊摔晕了，他脚边那堆果子别人拿不到，所以**已完成的 Map 必须重算**；
  - 汇总熊摔晕了，果子早送进大仓库了，所以**已完成的 Reduce 不用重算**！
  - 干活时大家先写私有草稿纸，汇总熊交卷瞬间“唰”地把草稿纸改名成正式账本（**原子重命名 Atomic Rename**），确保重复干活也不会算重账。
- **专治“慢吞吞熊”（Backup Tasks）**：快收工时，总有一两只踩进泥坑的拖后腿熊（**Straggler**）。村长直接派替补熊干同一份活，谁先交卷算谁的（实验里关掉这招，排序慢了整整 **44%**）！

> **一句话记住 MapReduce**：就近切筐本地放（Locality + Combiner），坏了 Map 重算 Reduce 免，收尾派替补治慢熊（Backup Tasks）！

---

### 文献 2：Bigtable — 🐻🍯 小熊超级蜂蜜档案柜

> **论文**：Fay Chang et al. *Bigtable: A Distributed Storage System for Structured Data*. OSDI 2006. [USENIX](https://www.usenix.org/legacy/events/osdi06/tech/chang.html)


**大背景：**  
小熊王国要存全森林几十亿只蜜蜂的蜂蜜账，传统关系数据库规矩太死板、跨行锁太慢，于是 Bigtable 造了一张按行名排好序的**三维大表格**：`(行键 Row, 列名 Column, 时间戳 Timestamp) -> 蜂蜜数据`。

- **Row Key（行键）**：只保**单行原子**，不搞跨行事务；聪明的熊把网址倒着写（如 `com.cnn.www`），让同一家的账本自然挨在一起，切成一个个 100–200MB 的小抽屉（**Tablet**）。
- **Column Family（列族）**：权限控制（**ACL**）、记账和压缩的基本单位，事先定好很少改，底下的小标签（Qualifier）随便加。
- **Timestamp（时间戳）**：同一个格子里按时间倒序留最近几个版本。

**三步找档案（类 B+ 树三层定位）：**  
想找某罐蜂蜜，千万别去烦大老板（**Master**，它只管分摊位、巡逻和收垃圾）！小熊客户端直接问门卫（**Chubby**，5 副本 Paxos 锁服务）→ 找到**永不分家的总目录（Root Tablet，永不分裂）**→ 找到分目录（**METADATA Tablet**）→ 直奔对应的管理员（**Tablet Server**）。空手问路最多跑 **3 趟**，记错路往回倒推最多 **6 趟**！

**写得飞快、读得省力（LSM-tree + 不可变石板）：**

- **写路径**：新账先一条条顺序记在共享大流水本上（每台服务器共享 **1 个 Commit Log** + **Group Commit** 凑批写，还配双写线程防 GFS 卡顿），再丢进桌面的内存便签（**Memtable**），随机写瞬间变成顺手记流水，快极了！
- **刻石板（Compaction 三兄弟）**：便签满了就刻成**永远不能改的石板（SSTable）**放进 GFS——**Minor** 把便签变石板；**Merging** 把几块石板合并；**Major** 把所有石板重刻成唯一一块，并**彻底擦掉“已删除”小叉号（Tombstones）**！因为石板不可变，**读石板根本不用加锁**，抽屉分裂时两个子抽屉直接共享旧石板！
- **四个提速小挂件**：常一起看的列族打包进 **Locality Group**（还能标 `in-memory` 免翻柜）；**两级读缓存**（高层 **Scan Cache** 记结果，底层 **Block Cache** 记 64KB 块）；**Bloom Filter** 在石板外贴纸条“里面绝对没这只熊”，免得白跑一趟；按块做**两遍压缩**。万一管理员宕机，大家把 64MB 流水本分段并行排序恢复，不用重复翻整本。

> **一句话记住 Bigtable**：三层目录靠 Chubby（空 3 过 6），写靠日志便签刻石板（LSM-tree + Major 清叉号），读靠分组缓存布隆过滤器！

---

### 文献 3：Spanner — 🐻🌍 小熊环球连锁银行与“超级手表”

> **论文**：James C. Corbett et al. *Spanner: Google's Globally-Distributed Database*. OSDI 2012. [USENIX](https://www.usenix.org/conference/osdi12/technical-sessions/presentation/corbett)


**以前为啥搞不定全球银行？**  
Bigtable 不支持跨行转账（无通用事务）；Megastore 虽然能跨国同步，但没有固定掌柜（**无长生命周期 Leader**），每家分店抢着写账本直接打架写崩了；手动拆 MySQL 搬一次家要耗两年！

**Spanner 的全球架构：**  
把父子关联账本交错装进同一个逻辑文件夹（`INTERLEAVE IN PARENT` 组成 **Directory**，搬家靠后台 `movedir`），装进能容纳多个不连续分区的 **Tablet** 容器；每个 Tablet 背后有一组 **Paxos** 分店，选出一位手握 **10 秒租约**的固定店长（**Long-lived Leader**，保证任何时候不会冒出两个重叠店长——**租约不相交不变式**）。

**镇店之宝：TrueTime 超级手表！**  
全球时钟总有误差，Spanner 干脆不装精确，让手表 `TT.now()` 报出一个**保证包住真实时间的区间 `[earliest, latest]`**（误差半宽 $\epsilon$，靠 **GPS + 原子钟 Armageddon Master** 双保险，用 **Marzullo 算法**踢掉撒谎的表，平均 $\bar{\epsilon} \approx 4\text{ms}$）。

**跨国转账怎么做到“绝对先后不错乱（外部一致性 External Consistency）”？**  
采用悲观锁（**2PL + wound-wait 防死锁**）+ **客户端驱动 2PC**（免得数据跨洋跑两遍）：

1. **Start 规则**：协调者店长给这笔转账挑个时间戳 $s \ge \text{TT.now().latest}$；
2. **Commit Wait 规则**：写完 Paxos 日志后，**千万别急着欢呼成功！硬憋着等到手表走过 `TT.after(s)` 才向客人宣布提交**（平均等 $2\bar{\epsilon}$）。  
   这么一憋，前脚刚成功的转账时间号 $s_1$，绝对严格小于后脚才开始的转账时间号 $s_2$（$s_1 < s_2$）！

**查账完全不排队（无锁只读事务）：**  
每家分店都有一个“安全时间线” $t_{safe} = \min(t_{safe}^{Paxos}, t_{safe}^{TM})$，只要你想查的时间点 $t \le t_{safe}$，随便找家分店直接**无锁读历史快照**！就算分店很久没人转账，店长也会靠 **`MinNextTS`** 定期推进安全时间；连改表结构（**非阻塞原子 Schema 变更**）都是先约好未来某个时间点再切换，老客户丝毫不受阻。

> **一句话记住 Spanner**：GPS 加原子钟造 TrueTime 区间表，Start 定号加 Commit Wait 硬等换来全球外部一致性，只读靠 $t_{safe}$ 全程免加锁！

---

## 第二幕：小熊邮局、餐厅与魔法传送门（高性能数据中心 RPC，文献 4–9）

### 文献 4：eRPC — 🐻📮 小熊普通邮局跑出火箭速

> **论文**：Anuj Kalia, Michael Kaminsky, David Andersen. *Datacenter RPCs can be General and Fast*. NSDI 2019. [USENIX](https://www.usenix.org/conference/nsdi19/presentation/kalia)


**打破偏见：**  
以前大家都以为，想把微秒级快递（RPC）送得飞快，必须斥巨资修“永不堵车专线”（**RDMA / 无损以太网 PFC / FPGA / 可编程交换机**）。可开了 **PFC** 一旦堵车就会引发全城连环死锁（**Head-of-line blocking / Deadlocks**）！

**eRPC 的惊天发现：**  
现代路口的大广场（**交换机动态共享缓冲 9–12 MB**）其实比马路上正在跑的信件（1 个带宽时延积 **BDP**，才 **19 KB**）大了几百倍！只要每条路线发出去还没回信的包裹不超过 **1 BDP**（靠 **Session Credits** 信用额度卡住），哪怕走最普通的大马路（**有损以太网 + 普通 UDP**），平时根本不会堵车丢信！

**四大“专攻常见情况（Optimize for the common case）”绝招：**

1. **前台后台混搭（Dispatch + Worker）**：几百纳秒能办完的小信件，前台 **Dispatch 线程**顺手就办了（省下 400ns 交接费）；超慢的大活（比如扫描查账）丢给后台 **Worker 线程**，免得堵死前台连拥塞提醒都发不出去。
2. **通讯录搬回大脑（CPU 管连接 + 恒定网卡开销）**：网卡（NIC）脑容量只有 2 MB SRAM，客人到 5000 位就失忆掉速一半；eRPC 把连接状态放进大内存 CPU 里，再用 **Multi-packet RQ 描述符**和可环形覆盖的 8 项 **RX CQ** 让每核网卡占地恒定不变，单机扛住近 2 万会话（全集群 200 万连接）！
3. **零拷贝 + 不等回执（Zero-Copy + Unsignaled）**：设计专门的 **`msgbuf` 布局**把第一包的信封和信纸贴紧（1 次 DMA 搞定）；平时发完信不等网卡打勾确认（**Unsignaled** 省回 25% 性能），万一极罕见地丢信重传，才咬牙阻塞清空发货台（**Flush TX DMA**）保证内存所有权安全。
4. **客户端驱动 + 偷懒版拥塞控制**：小信 1 去 1 回，大信靠 **CR / RFR** 小纸条驱动；在客户端用纯软件跑 **Timely**，平时不堵车（RTT < 50µs）直接绕过限速器（**Timely / Rate-limiter Bypass**）+ 一批看一次表（`rdtsc`），把拥塞控制开销从 20% 压到 9%。真丢包直接用最省心的 **Go-back-N**（5ms RTO）。

> **一句话记住 eRPC**：广场远大于 BDP，普通 UDP 照样飞！信用限流 + 零拷贝 + 专优常见小短快，软件也能打平硬件专线！

---

### 文献 5：FaSST — 🐻🏪 小熊连锁便利店：别自己翻货架，喊店员递更香！

> **论文**：Anuj Kalia, Michael Kaminsky, David G. Andersen. *FaSST: Fast, Scalable and Simple Distributed Transactions with Two-Sided (RDMA) Datagram RPCs*. OSDI 2016. [USENIX](https://www.usenix.org/conference/osdi16/technical-sessions/presentation/kalia)


**以前为啥越搞越累？**  
以前的土豪便利店（FaRM、DrTM）迷信**单边 RDMA（One-sided RDMA）**，让顾客自己跨过柜台翻远端货架（**旁路远端 CPU**）。结果惨不忍睹：查哈希表/B-Tree 这种带目录的货要伸手 **2 趟**；想 1 趟拿完只能把整件货塞进目录里（**Value-in-index**，读放大 **6–8 倍**）；更惨的是单边操作必须拉专属电话线（面向连接 **RC/UC QP**），分店一多网卡交换机直接撑爆失忆（**QP 缓存抖动**），几只熊合用一条电话线又抢话筒（**共享 QP 锁争用**掉速 **5.4 倍**）！

**FaSST 的反套路：放弃单边，改用双边数据报 RPC（Two-sided RDMA UD, SEND/RECV）！**  
别自己翻了，直接给对面店员发个小纸条让他帮着拿！

- **每核 1 个邮筒 + 一声门铃管一批（UD + Doorbell Batching）**：无连接 **UD** 每核只要 **1 个 QP** 就能给全森林发信，彻底消灭 QP 缓存抖动！不管一批信寄往多少家不同分店，全塞进这一个邮筒，只需敲 **1 次门铃（Doorbell）**通知网卡！寄给同一家店的还能合并进同一个信封（**Coalescing**），收信槽也循环复用（**Cheap RECV Posting**）。
- **协程分身术（Coroutines）**：每只线程小熊脑子里养 1 个 **Master 协程** + 20 个 **Worker 协程**（切换才十几纳秒），发出请求立刻让出位置切去干下一单，轻松藏住 10µs 的网络来回路费。
- **丢包怎么办？直接“重启这只熊”！**：作者实测 InfiniBand 传 50 PB 居然 **0 丢包**，于是干脆不写复杂重传协议！Master 盯着每个 Worker 进度，谁卡满 **1 秒**不动就判丢包，直接主动杀死本机进程当作节点宕机重启恢复——平时零负担，还能守住五个九可用性！
- **双边事务协议（OCC + 2PC）**：店员 **1 个 RTT** 就顺手搞定“读值 + 上锁（**Read and Lock**）”；提交时因为只传单条更新不传整桶，必须先等所有从副本小弟回 ACK（**Commit Backup**）再通知主副本老大解锁（**Commit Primary**），防乱序写坏货架。

> **一句话记住 FaSST**：单边 RDMA 规模大了会卡死，双边 UD 每核一邮筒 + 门铃批处理 + 协程隐藏延迟，罕见丢包直接重启当容错！

---

### 文献 6：Breakwater — 🐻🎟️ 小熊游乐园发门票（微秒级过载“防波堤”）

> **论文**：Inho Cho et al. *Overload Control for µs-scale RPCs with Breakwater*. OSDI 2020. [USENIX](https://www.usenix.org/conference/osdi20/presentation/cho)


**以前为啥一拥挤就全园瘫痪？**  
游乐园（微服务服务器）里每个项目只要几微秒（**$\mu$s-scale RPC**），每秒要接几百万游客。一旦大家一窝蜂涌过来（**RPC Incast**），门口保安光顾着收票、喊“满员了滚出去”，累到根本没空开过山车，全场吞吐归零（**接收活锁 Receive Livelock**）！

- **进门再赶人（服务端 AQM，如 CoDel）**：赶一个人的力气跟让他玩一趟过山车差不多，越赶越瘫！
- **游客在家自己猜着限流（客户端限流，如 SEDA/ORCA）**：消息慢一拍（1 RTT），游客上万时大家消息早就过时，一齐冲锋照样挤爆！连混合派（**DAGOR**）更新太慢也顶不住突发流量。

**Breakwater 的“发门票”神招（Server-driven Credit-based）：**  
老板直接在入口筑起防波堤——**没拿到门票（Credit）的游客不许出门**，在自家院里排队（快超 **SLO** 就自己放弃回家）。

1. **盯紧真实排队时间**：不用容易被长尾骗的“队列长度”，而是精确量**两阶段排队延迟**（数据包排队 + 线程排队）；还换用轻量 **Dispatcher 线程模型**（依托 Shenango），免得同核长项目挡住短项目造成假拥堵（**队头阻塞 HoL Blocking**）。每 RTT 按 **AIMD** 增减总门票池，人挤了还能发**负门票（Negative Credits）**往回扣！
2. **需求推测 + 故意超发门票（Demand Speculation + Overcommitment）**：别让游客专门打电话汇报“我想玩几次”（通信费太贵），只在持票进园时顺嘴捎带（**Piggybacking**）本地排队需求；怕部分游客拿票不来导致过山车空跑，老板按精确掌握的活跃游客数 $n_c$ 故意**超额发点票**保满载！
3. **懒人发门票（Lazy Credit Distribution）**：不挨家挨户敲门发，等游客玩完送客出门（发响应）时顺手把新门票塞他手里。
4. **延迟型 AQM 兜底**：万一超发那一点点真引起瞬间小拥挤，排队超过阈值（$2 d_t$）门口立刻秒拒合并回复。突发 1.4 倍流量时 **<20ms** 就稳如泰山（比 DAGOR 快 **25×**、比 SEDA 快 **79×**）！

> **一句话记住 Breakwater**：服务端看排队延迟发门票（Credit），靠捎带推测 + 适当超发 + 懒分发 + AQM 兜底，把过载挡在门外防活锁！

---

### 文献 7：NEBULA — 🐻🍽️ 小熊餐厅：把大仓库缩成小篮子摆上吧台！

> **论文**：Mark Sutherland, Siddharth Gupta, Babak Falsafi. *The NEBULA RPC-Optimized Architecture*. ISCA 2020. [DOI](https://doi.org/10.1109/ISCA45697.2020.00027)


**以前为啥乱套（两难困境）？**  
小熊餐厅里有很多小熊厨师（CPU 核心），前面有个传菜窗口（片上集成网卡 **soNUMA / $NI_{split}$**），客人的点菜单（$\mu$s 级 RPC）几微秒飞来一张：

- **笨办法 A（RSS / SRQ 多队列）**：给每只小熊面前固定放个小篮子，菜单来了盲猜着往不同篮子里分——结果有的小熊累死、有的闲死（**核间负载不均**）。
- **笨办法 B（RPCValet 单队列）**：合并成一个公共大队列，谁闲谁拿，终于公平了；可为了怕漏单，它给每个来过的客人在很远的大仓库（DRAM 主存）里都留了专属大柜子（上百 MB 缓冲，远超片上缓存），结果传菜员天天跑大仓库搬菜单，把厨房过道全堵死（**内存带宽干扰**），刚六成满就瘫了！

**NEBULA 老板的破局神招：**  
老板拿着 **$M/G/k$ 排队公式**一算顿悟了：客人催得很急（严苛 **SLO**），菜单在篮子里等太久就算炒出来也超时！所以篮子大小**根本不该按客人数量定，只该按“超时前最多能排多少道菜”来定**！

- **大仓库缩成小篮子，直接摆上中央大吧台（LLC）**：篮子从上百 MB 砍到几百 KB（16 核仅 81 KB），直接塞进片上高速大吧台（**LLC SRAM**），彻底告别主存抢路！
- **装不下当场秒拒（硬件 NACK）**：小篮子一满，说明新单子进去肯定超时，传菜窗口直接硬件喊“满员啦（**NACK**）”，让客人早点重试或换店。

**传菜窗口的三个硬件小帮手：**

1. **小本本记空格（LLC 位向量 Bitvector + 非关键路径清洗 Scrubbing）**：用 1 KB 小纸条标哪个 64B 小抽屉空着；万一有只厨师慢吞吞乱序还盘子卡住了队尾，小帮手就在没人忙时偷偷扫一遍腾空位，绝不耽误关键路径！
2. **超快拼图板（片上 CAM 重组）**：大菜单拆成 64B 碎纸条混着寄来，因为现在同时排队的单子极少（几百条封顶），装块按 `(snid, tid)` 一秒配对的 **CAM** 拼图板既飞快又几乎不费电（仅 45.3 mW）！
3. **提前递到厨师手边（NIC-to-core L1 预取导向）**：以前 **DDIO** 只敢把菜放吧台，因为不知道哪只熊来炒；现在单队列传菜员早就有“**先知（Prescience）**”能力！只要让每只熊手边最多备 2 道菜（**JBSQ(2)**），传菜员就能趁他炒第 1 道菜时发个**预取提示**，悄悄把第 2 道菜拉上他的个人砧板（**L1d**），而且**完全不用改缓存控制器和一致性协议**！

> **一句话记住 NEBULA**：按 SLO 排队上界把大缓冲缩进 LLC，满员硬件秒拒（NACK），位向量清洗 + CAM 拼图 + 先知预取直送 L1 砧板！

---

### 文献 8：HydraRPC — 🐻🪄 小熊双胞胎的“公共魔法黑板”（CXL 时代 RPC）

> **论文**：Teng Ma et al. *HydraRPC: RPC in the CXL Era*. USENIX ATC 2024. [USENIX](https://www.usenix.org/conference/atc24/presentation/ma)


**以前为啥绕远路？**  
两只小熊住隔壁房间，以前传话（传统消息传递 RPC，如 TCP/IP、RDMA）非得把东西打包抄成纸条（**序列化/反序列化**）、塞给邮差跑两趟（RDMA 也要 $2\,\mu\text{s}$）、对面拆包再抄一遍，又慢又费劲。

**魔法道具登场：**  
现在两间房的墙上嵌了一块**跨主机共享的魔法黑板（CXL HDM）**！伸手摸一下只要 **300ns**，还能直接按格子改字（`CXL.mem` 字节可寻址 + **原地更新 In-place Updates**）——再也不用打包拷贝（**零拷贝、免序列化**）！

**HydraRPC 怎么玩转魔法黑板？**

- **小格子信箱 + 大数据黑板**：黑板上划出请求/响应队列（每格仅 64 位，只写一个指路偏移量 **offset** + 1 位**到达小旗子 arrival flag**）和对齐的数据区（**Data Area**），传指路牌不搬重物；小活儿直接内联干完（**Run-to-completion**），还能原地复用格子写回复。
- **不准抄进私人草稿本（非缓存共享 Non-cachable Sharing）**：眼下硬件还不支持跨房自动同步草稿本（缺 `CXL.cache` 硬件一致性），怕两只熊各看各的旧缓存看花眼，干脆用 **MTRR** 标成不可缓存，或者用 **`clflush` / `ntstore` + 内存屏障（`sfence`/`lfence`）**绕过本地缓存直接读写黑板！
- **打盹闹钟省体力（优化轮询）**：一直干瞪眼盯黑板太费 CPU，小熊用 SSE3 的 **`monitor`/`mwait`（用户态 `umonitor`/`umwait`）**盯住那行缓存，没动静就闭眼打盹省电，对面一写字瞬间惊醒！（以后硬件支持了还能升级 PCIe **MSI 中断**）。
- **省地盘 + 防写爆**：队列用固定内存池、数据区用两级分配器，两只熊之间的多条线路**共享同一个队列**；再套个动态**滑动窗口（Sliding Window）**防高并发把黑板写拥堵。结果 64B 小包只要 **1.47µs**，大包（>4KB）直接碾压 RDMA-RPC 最高 **247 倍**！

> **一句话记住 HydraRPC**：用 CXL 共享黑板替代邮差传信，靠 offset 原地免序列化、非缓存保可见、`monitor/mwait` 节能唤醒、滑动窗口控流量！

---

### 文献 9：NetRPC — 🐻🚦 小熊十字路口的“智能交警亭”（网内计算 RPC）

> **论文**：Bohan Zhao et al. *NetRPC: Enabling In-Network Computation in Remote Procedure Calls*. NSDI 2023. [arXiv](https://arxiv.org/abs/2212.08362)


**痛点在哪？**  
十字路口的**可编程交换机（Tofino / 网内计算 INC）**能在包裹路过时顺手帮小熊算好账（比如边传边把大家的数字全加好），快得飞起！可以前想用它太折磨熊了：得请懂 **P4** 的交通大师手写几千行底层包处理代码，而且交警亭硬件死板（不会算小数、**RMT 流水线**每阶段只能翻 1 次账本），更离谱的是每次换个新任务都要**把路口封锁重启好几分钟**！

**NetRPC 的套壳魔法：**  
在应用和交警亭之间架了两层桥——上层 **RPCLayer**（几乎不改 **gRPC**，只在 `protobuf` 里加个配置文件，普通货走老路，特殊货 **IEDTs** 进交警亭），下层 **INCLayer**（管可靠传输、流控和硬件共享）。

- **5 句万能积木（5 种 RIPs + `NetFilter` JSON）**：干脆放弃写复杂循环和分支，只用 5 个原语（`Map.addTo`、`Map.get`、`Map.clear`、`Stream.modify`、凑齐人数才放行的 **`CntFwd`**）就能拼出同步聚合、异步聚合、键值缓存、Paxos 投票四大类 INC 应用，代码量暴降 **97%+**！交警亭开机只装一套通用 P4 程序，运行时由控制器动态下发配置，**不用重启**就能多款应用一起跑！
- **翻牌子防重复加账（幂等重传）**：每条流挂一块 256 位小翻牌板（**位图 + `flip` 位**），重寄来的包一看牌子早翻过了，就跳过加减和清零，只让查结果——省得等终点逐包回确认！
- **擦黑板三策略权衡（`Map.clear`）**：`copy`（省地盘但慢）、`shadow`（双倍地盘快，但要绕圈 recirculation 吞吐最低）、`lazy`（不擦黑板只记旧底数做差值，不溢出时又快又省）。
- **聪明兜底不翻车（软件 Fallback）**：交警不会算小数就先放大变 **32 位定点数**，万一算溢出了、或表满了（靠**两级地址映射 + 周期近似 LRU** 精打细算腾位），自动绕过交警交给终点大熊用软件精算！堵车则靠**带内 ECN + AIMD** 控速（防 `CntFwd` 等最慢者导致 RTT 失真）。

> **一句话记住 NetRPC**：gRPC 套壳 + 5 个万能原语 + 通用不重启交换机，靠位图幂等重传、ECN 控速与软件兜底把网内计算变傻瓜式服务！

---

## 第三幕：小熊故事大王与魔法图书馆（LLM 推理与范式，文献 10–14）

### 文献 10：vLLM / PagedAttention — 🐻📓 小熊作家写连载：把整本草稿本撕成活页纸！

> **论文**：Woosuk Kwon et al. *Efficient Memory Management for Large Language Model Serving with PagedAttention*. SOSP 2023. [arXiv](https://arxiv.org/abs/2309.06180)


**以前为啥书桌老爆满？**  
故事大王熊（LLM）每吐一个新字（Decode 阶段，极吃显存带宽 **Memory-bound**），都得回头翻前面写过的所有笔记（**KV Cache**）。可以前的系统（Orca、FasterTransformer）猜不到小熊会写多长，只好给每只来听故事的熊**提前包下一整本连续的厚空白本（按最大长度静态预分配）**。结果书桌（显存）真正用来写字的只占 **20%–38%**！剩下的全是：还没写到的空页（**预留浪费**）、提前收尾剩下的白页（**内部碎片**）、以及两本厚书之间塞不进新书的小缝（**外部碎片**，线上太忙根本没空挪书紧缩），更别提让几只熊共用同一段故事开头了！

**PagedAttention（vLLM）神来之笔：把厚本子拆成活页纸！**  
抄了操作系统“**虚拟内存分页**”的作业——把每只熊的连续笔记切成一个个固定大小的小活页块（**KV Block**，默认 $B=16$ 个 token），书桌上哪有空缝就往哪塞，全靠一张目录卡（**Block Table**）记录逻辑顺序！

- **近零浪费**：外部碎片直接清零，内部碎片最多只剩最后一张活页没写满，有效显存利用率飙到 **96.3%**！
- **一页纸拼着用（引用计数 + 块级写时复制 CoW）**：好几只小熊用同一个开头编不同结局（**并行采样 Parallel Sampling**、**束搜索 Beam Search**、**共享前缀 Shared Prefix**），前面的活页纸直接共用，谁改最后一页就只复印那一页！底层 CUDA 算子只认物理活页清单，还能把不同解码方式混在一批里算！
- **书桌真爆了咋救场（抢占与恢复）**：按故事组（**Sequence Group**）先把最新来的整套暂停（**All-or-nothing**），提供两招恢复——**Swapping**（搬去 CPU 内存大柜子并暂停接新客）或 **Recomputation**（直接扔掉笔记，等有空把写过的字拼上原题一口气重算 Prefill，小块下比搬 PCIe 更快）！多卡张量并行时，大家词位同步，总调度员发一张公共目录卡就行。结果吞吐直接暴涨 **2–4 倍**！

> **一句话记住 vLLM**：把连续 KV Cache 拆成非连续活页块（PagedAttention），消灭碎片、CoW 共享前缀，吞吐翻几倍！

---

### 文献 11：AlpaServe — 🐻🎭 小熊杂技团拼团演大戏（模型并行玩转统计复用）

> **论文**：Zhuohan Li et al. *AlpaServe: Statistical Multiplexing with Model Parallelism for Deep Learning Serving*. OSDI 2023. [USENIX](https://www.usenix.org/conference/osdi23/presentation/li-zhouhan)


**以前的死板规矩：**  
马戏团要同时接几十个独立大模型的演出订单，单张舞台（GPU 显存）最多塞 1–2 个大道具，而且观众点单忽冷忽热（峰值流量是平时的 **50 倍**），现场搬大道具换场（**Swapping**）要好几秒直接超时。以前流行“**纯复制（Replication-only）**”——觉得只要单卡放得下，就老老实实单卡演；结果热门节目那张舞台排长队超时违约（**SLO**），旁边冷门舞台却在拍蚊子！

**AlpaServe 的逆向奇招：就算单卡装得下，也要拼团切着演！**  
把好几个大模型都用**模型并行**切开，**共置（Co-locate）**到同一组多卡大舞台上（总显存占的一样多）。这叫**统计复用（Statistical Multiplexing）**：不管哪个节目突然爆单，整组舞台的所有显卡一齐上阵帮它演，瞬间削平排队延迟！

- **两种切法怎么挑？**
  - **算子内并行（Intra-op）**：好几只熊同唱一句词，**能砍低单次延迟**，但合唱对拍（集合通信）费劲拉低峰值吞吐，专治 **SLO 极严苛**的场景；
  - **算子间流水线（Inter-op）**：接力唱不同段，通信极少吞吐高，但怕各段长短不均卡在最慢那段（**木桶效应 Uneven Partition**），适合高吞吐场景。
- **防大块头堵路 + 模拟器排班**：用高保真离散事件模拟器指导两级放置算法——先按耗时把大模型和小模型分进不同桶（**Model Buckets**），免得小节目排在大块头后面被堵死（**Convoy Effect**）；还帮推理改造了编译器（Inter-op DP 只管压低最慢那段、单层剖析从 $O(K^2)$ 缩成 $O(K)$）。同等 99% SLO 达标率下最多省 **2.3× GPU**、扛 **10× 流量**！（当然，要是单卡大到能装下全部模型，或者全场已经满载，纯复制更省心）。

> **一句话记住 AlpaServe**：单卡装得下也故意用模型并行拼团共置，靠统计复用齐心扛突发，按延迟分桶防车队效应！

---

### 文献 12：Transformer — 🐻👀 小熊看图说话：告别排队传话，大家一眼全看见！

> **论文**：Ashish Vaswani et al. *Attention Is All You Need*. NeurIPS 2017. [arXiv](https://arxiv.org/abs/1706.03762)


**老办法为啥慢又忘词？**  
以前翻译句子靠 **RNN/LSTM**——小熊排长队一个传一个（**顺序操作 $O(n)$ 没法并行**），排在后面的干瞪眼，句子一长头尾早传走样了；**CNN** 像戴着小望远镜每次只看隔壁几只熊，相隔很远得叠好多层才能搭上话（路径 $O(\log_k n)$）。

**Transformer 的革命：扔掉循环和卷积，全员站上大舞台“一眼全看见”！**  
靠**自注意力（Self-Attention）**，任意两个词一步直连（最大路径 **$O(1)$**），全句同时算（顺序操作 **$O(1)$**）！

- **缩放点积注意力（Scaled Dot-Product Attention）**：每个词小熊掏出三样东西——“我想找啥（**Query, $Q$**）”、“我是啥标签（**Key, $K$**）”和“我肚里的干货（**Value, $V$**）”。用 $QK^T$ 算匹配度后，特地**除以 $\sqrt{d_k}$**——因为维度大了点积容易爆表，会把 **Softmax** 挤进梯度几乎为零的死水区学不动！
- **多头注意力（Multi-Head Attention）**：光一双眼睛看容易混成一锅粥，派 **8 只小熊（$h=8$）**戴不同滤镜同时看（语法头、指代头、搭配头），拼一块总算力还和单头差不多！
- **编码器+解码器（Encoder-Decoder）**：编码器每层 2 关（自注意力 + 逐位置 **FFN**），解码器每层 3 关，开头多一把遮眼扇（**Masked Self-Attention**，把后面未来的词盖成 $-\infty$ 防止偷看答案），每关外面都裹着防梯度消失的“**残差连接 + LayerNorm**”。
- **波浪座位号（正弦/余弦位置编码 Positional Encoding）**：不排队就分不清先后，给每个词加上几何波长的正弦/余弦座位号，既方便算相对距离，遇到比训练集更长的句子还有机会外推！

> **一句话记住 Transformer**：抛弃 RNN 串行，靠缩放点积 + 多头自注意力实现 $O(1)$ 并行与直连，配掩码与正弦位置编码称霸序列建模！

---

### 文献 13：RAG — 🐻📚 小熊开卷考试：肚里有墨水 + 手边带百科全书！

> **论文**：Patrick Lewis et al. *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*. NeurIPS 2020. [arXiv](https://arxiv.org/abs/2005.11401)


**闭卷考试的烦恼：**  
纯靠死记硬背的大脑小熊（纯参数化模型如 **BART、T5**）有四大硬伤：世界变了知识过时就得重回学校重训、容易一本正经胡编乱造（**幻觉**）、查不清话从哪来、记精确事实效率低。

**RAG（检索增强生成）的开卷考试法：**  
把**会写作文的大脑（参数化记忆 BART-large）**和一套**随时可翻的维基百科全书（非参数化记忆：2100 万条 100 词文本块，靠 DPR + FAISS HNSW 毫秒搜 top-$k$ 页）**拼在一起端到端微调，连“该翻哪页”都不用老师标！

- **两种翻书姿势**：
  - **RAG-Sequence**：选定**同一页书**写完一整句，最后把 top-$k$ 页的整句概率加权合并（解码分精算的 **Thorough** 和偷懒置零省前向的 **Fast**），适合单证据问答，写出来更多样；
  - **RAG-Token**：每吐**一个词**都能瞄一眼不同的书页（直接套标准单次 Beam Search），特别擅长把多页零碎事实缝成一句（如 Jeopardy 出题）。
- **聪明省力招 + 绝活**：训练时**刻意冻住书本编码器（$\text{BERT}_d$）**，只调提问编码器（$\text{BERT}_q$）和写字大脑，免得像 REALM 那样天天重建 2100 万页索引累垮；更绝的是**知识热插拔（Index Hot-swapping）**——换届了直接把 2016 年百科换成 2018 年百科，不用重训立马答对新领导人！唯一小心的是写童话这种不太需要查书的任务，翻书熊会偷懒躺平永远递同一页（**检索坍塌 Retrieval Collapse**）。

> **一句话记住 RAG**：参数大脑配非参数外挂百科，冻住文档索引省重算，按句（Sequence）或按词（Token）翻书还能热插拔换知识！

---

### 文献 14：Chain-of-Thought（CoT） — 🐻✏️ 小熊做应用题：别一口报答案，把草稿步骤念出来！

> **论文**：Jason Wei et al. *Chain-of-Thought Prompting Elicits Reasoning in Large Language Models*. NeurIPS 2022. [arXiv](https://arxiv.org/abs/2201.11903)


**以前为啥大熊也算不对小学应用题？**  
以前教大模型做题，要么花大钱雇老师写海量解题过程重新微调，要么给几道“题目 → 答案”例题让它直接蒙（**标准少样本提示**）——一碰到多步算术、常识或符号题，模型再大也照样翻车。

**思维链（CoT）的“四两拨千斤”：**  
压根不用改大脑权重！只要在少样本例题里顺手加上中间自然语言草稿（`<问题, 思考步骤, 答案>`），足够大的熊就会照葫芦画瓢，在报最终答案**之前**一步步把推导过程说出来，相当于给难题动态分配了更多“打草稿的计算步数（tokens）”！

**三组绝妙对照实验戳破真相：**

1. 只给干巴巴的公式（**Equation only**）→ 语义复杂的 GSM8K 照样不会拆；
2. 中间只敲等长省略号 `...` 凑计算量（**Variable compute only**）→ 没用，证明不是光多算几个字就行；
3. 先蒙答案再补解释（**CoT after answer**）→ 退回原地，证明大脑必须**顺着前面刚说出来的思考步骤去推后面的答案**！

**魔法是有门槛的（涌现能力 Emergent Ability）：**  
这招只在 **~100B 以上的大熊**身上突然灵验（PaLM 540B 不微调直接刷新 GSM8K、StrategyQA，还能在超长 OOD 符号题上泛化）；**小熊（<10B）**学着打草稿反而满嘴顺溜但逻辑胡扯，分数比直接蒙还低！当然，它也不保证每步推理绝对符合事实逻辑。

> **一句话记住 CoT**：不用微调，在答案前引导大模型用自然语言一步步打草稿，100B 以上涌现多步推理神力！

---

## 第四幕：小熊超级工厂与算力巨无霸（AI 加速器与超节点，文献 15–22）

### 文献 15：DianNao（电脑） — 🐻🏭 小熊迷你算术工坊：算盘再快，搬砖慢也白搭！

> **论文**：Tianshi Chen et al. *DianNao: A Small-Footprint High-Throughput Accelerator for Ubiquitous Machine-Learning*. ASPLOS 2014. [DOI](https://doi.org/10.1145/2541940.2541967)


**以前芯片设计的盲区：**  
老式 ML 加速器总爱狂堆算盘，忘了大仓库（主存 DRAM）里躺着几亿个神经网络参数，搬砖太慢直接把算盘加速全吃光（**访存墙 / 阿姆达尔定律**）；也不可能把所有神经元全铺在硅片上（面积平方暴涨）。

**DianNao 的“访存第一”迷你工坊（65nm 仅 $3.02\text{ mm}^2$，485 mW）：**

- **切块轮流算（Loop Tiling + 8 级流水线 NFU）**：把大网络切成小块，喂给 256 个 **16 位定点乘法器**（面积缩 6×、功耗降 7× 精度几乎无损）+ 加法树 + **16 段分段线性插值**算激活函数。
- **扔掉通用 Cache，换三个专属小托盘（Split Scratchpads）**：神经元的托盘只要 32B 宽（**NBin / NBout**），权重的托盘要 512B 宽（**SB**），共用传统 Cache 又浪费宽度又费电（高相联查标签能耗爆炸）。换成 3 个专属小托盘 + 3 个**解耦 DMA** 提前搬砖掩盖延迟！
- **零停顿转盘绝技**：**NBin** 只挪指针不搬数据就旋转复用输入，做池化（Pooling）时边装边**局部转置**；**NBout** 双向旋转暂存未算完的部分和，省去反复倒腾回大仓库。
- **清醒的能耗真相**：它比 SIMD 核快了 **117.87 倍**（几乎是算子比 62× 的两倍，因为 SIMD 净在等数据），但算上主存电费后总能耗只降 **21.08 倍**——证明当片上算盘省电到极致后，**片外主存搬运成了新的能耗大魔王**！

> **一句话记住 DianNao**：访存优先、分块复用，用三块宽窄各异的 Scratchpad + 解耦 DMA + 16 位定点流水线，以极小面积跑出百倍提速！

---

### 文献 16：NVIDIA A100 — 🐻🚀 小熊全能变形金刚厂（强扩展 + 七分身）

> **论文**：NVIDIA. *NVIDIA A100 Tensor Core GPU Architecture*（White Paper）. 2020. [PDF](https://images.nvidia.com/aem-dam/en-zz/Solutions/data-center/nvidia-ampere-architecture-whitepaper.pdf)


**新挑战：**  
训练一个固定大模型因为层与层有先后依赖，必须全链条提速（**强扩展 Strong Scaling**），算盘变快 2–4 倍时数据通道很容易卡脖子；同时云厂商既要拿它拼千卡巨无霸，又要切开给小任务用还不许互相抢路。

**Ampere 变形金刚五大绝技（7nm，108 SM）：**

1. **第三代 Tensor Core + 结构化稀疏**：新增免改代码的 **TF32**（比 V100 FP32 快 ~10×）、BF16、FP64；开启**细粒度结构化稀疏**后有效算力再翻倍（FP16 飙到 **624 TOPS**），而且 4× 算力只需 **3×** 喂料带宽！
2. **抄近道喂料 + 拆哨子异步干活**：Tensor Core 改成 **32 线程组团**，读共享内存（SMEM）减半；新加异步直通指令 **`load-global-store-shared`（`memcpy_async`）**，原料从全局内存直滑 SMEM，**绕过寄存器文件（RF）**，把 L1+SMEM 访问从 6 次砍到 **2 次**！再把集合哨子拆成不阻塞的 **`arrive()`** 和 **`wait()`**，边搬原料边算题！
3. **40MB 双分区 L2 + 硬件压缩**：两个分区紧贴各自 SM 靠硬件保一致，支持热数据**驻留控制**，硬件压缩给稀疏/可压缩数据变出最高 **4× 带宽 / 2× 容量**。
4. **第三代 NVLink（600 GB/s）**：12 条高速滑梯配 **NVSwitch** 全连 8 卡，还**新增要求所有写操作必须返回目标确认**防出错。
5. **七分身硬隔离（MIG）**：一颗大卡物理切成最多 **7 个独立小卡**，连 SM、片上通道、L2、内存控制器到 DRAM 总线**全路径硬件隔离**，互不抢路、互不背锅！

> **一句话记住 A100**：稀疏算力翻倍 + 绕寄存器直通异步喂料 + 双区压缩 L2 + 600 GB/s NVLink3 + 全路径硬隔离 MIG，上可千卡超算下可一卡七用！

---

### 文献 17：NVIDIA Tesla — 🐻🎨 小熊画室大合并：画画熊与算术熊合体！

> **论文**：Erik Lindholm et al. *NVIDIA Tesla: A Unified Graphics and Computing Architecture*. IEEE Micro 2008. [DOI](https://doi.org/10.1109/MM.2008.31)


**老画室的尴尬：**  
早期显卡把画点线的（**顶点处理器**）和涂色的（**像素处理器**）按 3:1 死板分房养着——遇到大三角形涂色熊累死、画点熊闲死，小三角形反过来，DX10 新加几何着色器后更没法配比；更惨的是想拿显卡做科学计算，老线程互不说话！

**Tesla（GeForce 8800）开天辟地：**  
把顶点、几何、像素和通用计算**全合进同一套可扩展流处理器阵列（SPA → TPC → SM → 标量 SP）**，调度器谁闲派给谁，再也不偏科！并立下现代 GPU 三块基石：

- **SIMT 执行引擎（单指令多线程）**：不像 **SIMD** 把向量宽度硬塞给程序员手操，SIMT 每只小熊有自己独立进度条（PC）和寄存器，每 **32 只编一队（Warp）**听同一声口令！队里有人走岔路（**分支分歧**），硬件靠**分支同步栈**分批走完自动汇合，别的 Warp 完全不耽误！
- **抛弃 4 维向量，全面标量指令（Scalar ISA）+ PTX**：不用费劲凑 4 个数打包，配合虚拟指令 **PTX** 跨代兼容。
- **透明扩展（Transparent Scaling）**：同 Grid 里的施工队（**CTA / Thread Block**）互不通信（队内靠 **16KB Shared Memory** 共享同步，跨阶段靠 Global Memory），所以同一份编译程序放进不同核数显卡**免重编译自动加速**！图形端顺带靠 **Early-Z** 和 **CSAA**（16 覆盖压缩到 4×/8× 存储）狂提画质。

> **一句话记住 Tesla**：首创统一图形与计算架构，用 SIMT 32 熊一队 + 标量指令 + 独立 CTA 奠定现代 GPGPU 地基！

---

### 文献 18：CUDA — 🐻📋 小熊工地排班说明书（可扩展并行编程模型）

> **论文**：John Nickolls et al. *Scalable Parallel Programming with CUDA*. ACM Queue 2008. [DOI](https://doi.org/10.1145/1365490.1365500)


**为什么需要这份说明书？**  
Tesla 建好了众核大工地，但以前写显卡计算必须假装在“画三角形”拐弯抹角；Pthreads/OpenMP 又管不好成千上万只小熊的细粒度并行。

**CUDA 给 C/C++ 加的极简三件套：**

1. **三层工地组织**：单只小熊（**Thread**）→ 住在同一 SM 的施工小组（**Thread Block**，当年上限 512 熊）→ 整个大工程（**Grid**），用 `kernel<<<dimGrid, dimBlock>>>` 一键开工。
2. **一条定海神针般的禁令**：**同一 Grid 里的不同 Thread Block 绝对不许直接串门聊天**，也不许递归或半路生新线程！正因为不串门，才绝不会互相干等死锁，硬件分发器（**CWD**）把小组随便塞给 14 个 SM 还是 100 个 SM 都能**透明扩展**！
3. **三级存货柜 + 单指令集合哨**：私人兜（寄存器 / Local Memory）、小组专属 **16KB 显式管理片上 `__shared__` 盒**（程序员亲手挑热数据放进来防隐式 Cache 乱踢，同组靠硬件指令 **`__syncthreads()`** 对齐）、全工地大仓库（`__device__` Global Memory，靠对齐**合并访存 Coalescing** 和 `atomicAdd()` 归约提速）。

> **一句话记住 CUDA**：Grid → Block → Thread 三层组织 + 显式共享内存 + “同 Grid 内 Block 禁通信”铁律，让并行代码零修改跨代扩展！

---

### 文献 19：Pascal GP100 & NVLink — 🐻⚡ 小熊大口袋超跑 + 高速立交桥

> **论文**：NVIDIA. *NVIDIA Tesla P100*（White Paper）. 2016. [PDF](https://images.nvidia.com/content/pdf/tesla/whitepaper/pascal-architecture-whitepaper.pdf)


**四大旧痛点：**  
多卡通信全挤在 32 GBps 的窄桥（**PCIe Gen3**）上；GDDR5 带宽功耗到顶；以前抢占任务只能等整个小组干完（**Thread Block 级粗抢占**），没法随时打断做 QoS 虚拟化或调试；早期统一内存一缺页就崩溃，非得把全量数据提前塞死在显存里。

**Pascal GP100 的四大超进化：**

1. **“大口袋小缓存”倒置设计**：CPU 是大缓存小寄存器，GP100 反其道而行——砍半单 SM 算力、扩到 56 个 SM，让全芯片**寄存器飙到 14 MB**（L2 仅 4 MB），**寄存器/算力比翻倍**！按**利特尔法则**，11 万并发小熊兜里揣满在途加载，硬扛 **2µs** 访存延迟，大大减轻手写延迟隐藏代码的痛苦！还齐备 2× 速率 **FP16** 和 1/2 速率 **FP64**。
2. **CoWoS 叠叠乐显存（HBM2）+ SXM2**：4 堆显存叠在硅中介层上，4096 位超宽通道飙出 **720 GBps**（同功耗 3× 带宽）；SXM2 把供电稳压器挪到脚边省压降。
3. **两大贴心硬件能力**：**指令边界抢占**（随时打断随时恢复，支撑 QoS 虚拟化和动态调试）；**统一内存缺页停顿（Page-Fault Stall）**（谁缺页只罚那一只小熊原地等，其余几万只照常干活，解锁**按需懒分页** + 49 位 512TB 寻址）。
4. **NVLink 立交桥（160 GBps = 5× PCIe）**：统一地址直接读写；**巧妙的 25-bit CRC** 放包头顺手把“上一包的载荷”一块验了省开销；256B **Posted Write** 链路效率高达 **94.1%**！DGX-1 把 8 卡排成**混合立方网格（Hybrid Cubed Mesh）**，每卡直连 4 位邻居。

> **一句话记住 Pascal & NVLink**：大寄存器堆扛延迟 + HBM2 提带宽 + 指令级抢占与懒分页统一内存 + 5 倍速 NVLink 立方互联！

---

### 文献 20：TPUv2 / TPUv3 — 🐻🚂 小熊专列超算：不请外部中转站，芯片手拉手同步！

> **论文**：Norman P. Jouppi et al. *A Domain-Specific Supercomputer for Training Deep Neural Networks*. CACM 2020. [DOI](https://doi.org/10.1145/3360307)


**为什么推理芯片 TPUv1 干不了训练？**  
训练比推理难五倍：要全局同步权重、算反向传播、存 10 倍激活值（TPUv1 的 34 GB/s DDR3 根本搬不动）、算法天天变（如 **Batch Normalization**）、还要累加微小梯度（8 位整型装不下，IEEE `fp16` 又容易下溢非得软件折腾 **Loss Scaling**）。而且老式 CPU **参数服务器（PS）**走外部交换机，尾延迟炸裂又烧钱。

**Google 领域专用超算（256 芯片 TPUv2 / 1024 芯片 TPUv3）：**

- **芯片手拉手（片上 ICI + 2D Torus）**：把交换机直接刻进芯片（占 13% 面积），每颗伸出 4 条 **ICI** 线直连成甜甜圈网（**2D Torus**，对分带宽高达 15.9 / 42.0 Tbits/s），绕开 CPU 和外置交换机，用去中心化 **All-Reduce 同步训练**碾压参数服务器！
- **拆小算盘 + 发明 `bf16`**：把 TPUv1 笨重的单个 `256×256` 拆成多个 **`128×128` 脉动阵列（MXU）**，同等面积卷积利用率高 **1.6 倍**；设计 **`bf16`**（保留 `fp32` 的 **8 位指数**彻底免去 Loss Scaling，把尾数缩到 **7 位**，乘法器面积和能耗直接砍半，内部仍用 `fp32` 累加！）。另加 **HBM（700–900 GB/s）**、**二维 `128×8` VPU + 平方根倒数指令**专克 Batch Norm。
- **编译器当大管家（TensorFlow + XLA）**：芯片双核顺序 **VLIW**、连硬件缓存都不要，全靠 **XLA 编译器**静态安排每步 DMA 搬运和**二维算子融合**（提速 1.8–6.3×）！
- **战绩与短板**：千卡跑 CNN/RNN 生产模型线性扩展高达 **96%–99%**，但遇到带不规则查表（**Embeddings**）的 MLP 就会被访存拖累，扩展跌至 **14%–40%**。

> **一句话记住 TPUv2/v3**：片上 ICI 织 2D Torus 跑 All-Reduce，`128×128` MXU 配 `bf16` 免 Loss Scaling，XLA 静态融合飙出千卡超算！

---

### 文献 21：AMD CDNA3（MI300X vs MI325X） — 🐻🔋 小熊双胞胎跑马拉松：拼蛮力还是省电给后勤？

> **论文**：Bagus Hanindhito, Bhavesh Patel. *Characterizing Performance, Power, and Energy of AMD CDNA3 GPU Family*. SC 2025. [DOI](https://doi.org/10.1145/3712285.3759768)


**一场神仙对照实验：**  
AMD 家的双胞胎旗舰 **MI300X** 和 **MI325X** 肌肉配置（8 XCD、304 CU、2100 MHz）**完全一样**，只差两样东西——弟弟 MI300X 背 **192GB HBM3** 限吃 **750W**；哥哥 MI325X 背 **256GB HBM3E**（实测带宽高 **16.1%**；论文观测到它物理上可能是 288GB、32GB 未启用，这属于推测而非 AMD 官方说明）能吃 **1000W**。

**全身体检挖出四大硬核规律：**

1. **小口袋抢着用，标量运算腰斩**：每 CU 里向量乘加（`fma3`）靠独享 128 KiB **VGPR** 双发射（**Dual-issue**）能跑 **99%** 峰值，但标量-向量运算因为 4 个 SIMD 抢一块 **12.5 KiB SGPR**，吞吐直接掉一半！
2. **跨插槽传货大缩水**：同 Socket CPU-GPU 和卡间 **xGMI** 都能跑 92–96 GB/s，一跨插槽走 **UPI** 带宽暴跌至 ~60 GB/s；8 卡跑 HPL 时 xGMI 通信耗电挤占整板功耗，还会拉低核心主频 2.9%！
3. **“同功耗下把电让给显存”神操作（`MI325XM`）**：把哥哥也限功到 750W，再手动压低核心频率上限 200MHz（**`MI325XM`**），把省下的电全喂给 **HBM3E 显存**！
4. **看负载挑模式**：
   - **纯算力狂魔（HPL、大 GEMM）**：靠主频吃饭，1000W 满载哥哥吞吐和能效双第一；
   - **访存/大模型推理（HPCG、`fp64` GEMV、高并发 >8 的 DeepSeek-R1 671B）**：**手动省电给显存的 `MI325XM` 能效全场冠军**（低并发则是弟弟 MI300X 最省电，但 128 并发时弟弟会 **OOM** 爆显存；而 **1000W 满载哥哥在所有 LLM 推理里能效最差**）！

> **一句话记住 CDNA3**：SGPR 共享拖慢标量、跨 UPI 掉带宽；同功耗下“手动降核心频保 HBM3E 带宽（`MI325XM`）”在访存和高并发 LLM 推理中能效封神！

---

### 文献 22：Huawei CloudMatrix384 — 🐻🏰 小熊 384 间全联通大城堡（UB 超节点 + PDC 分离）

> **论文**：Pengfei Zuo et al. *Serving Large Language Models on Huawei CloudMatrix384*. arXiv 2025. [arXiv](https://arxiv.org/abs/2506.12708)


**超级大模型的四大坎：**  
服务 671B 稀疏 MoE 大模型（**DeepSeek-R1**，256 专家选 8）和百万上下文时，老集群跨机柜带宽断崖式下跌、CPU 和 NPU 配比焊死、而且传统缓存中心架构（如 Mooncake）因本地和远端内存速度差太远，必须把请求死死绑在存着 KV 缓存的机器上，导致冷热不均和内存孤岛。

**CloudMatrix384 硬件大城堡 + 三条专用公路：**  
靠全对等、无阻塞的 **Unified Bus（UB 统一总线）**，把跨 16 机柜的 **384 颗昇腾 910 NPU** 和 **192 颗鲲鹏 CPU** 连成一台“巨无霸单机”（跨机带宽损耗 <3%、延迟增 <1µs）！三条路各走各的：

- **UB 平面**：超节点内全对等算力协同 + 访问全城堡池化 CPU 内存；
- **RDMA 平面**：专送 Prefill 刚算出来的**活跃 KV Cache** 给 Decode，**物理隔离**免得打断 Decode 焦急的 MoE 专家通信；
- **VPC 平面**：Qingtian DPU 负责管理和外部存储。

**CloudMatrix-Infer 四大推理杀招：**

1. **PDC 对等分离 + 无状态调度**：把看题（**Prefill**，EP32）、答题（**Decode**，**LEP 大规模专家并行 EP320，每 Die 专精 1 个专家**砍延迟）和记笔记（**EMS 分布式缓存池**）彻底拆开！UB 把全城堡 CPU 内存拉成平地，谁闲谁接单，实现**轻量级无状态调度**！
2. **Decode 极致低延迟优化**：融合通信算子 **`FusedDispatch`/`FusedCombine`** 用 **AIV-Direct** 绕开笨重的 SDMA 启动延迟经 UB 直写远端，发出前先 **Early Quantization** 压成 INT8（7.5 KB/token）并用**静态双缓冲**防撞车；MLA 原生以 **NZ 格式**存 KV 省转换；双微批次流水线**非对称拆核**（Attention 16 AIC+32 AIV vs MoE 8 AIC+16 AIV）完美重叠；**MTP** 采样熔入芯片计算图，消灭 CPU 交互气泡！
3. **Prefill 混搭流水线**：MLA 用 **SP-TP-SP** 混合并行 + Sequence Packing 消掉长短题不均，大流量 All-to-All 交给 **SDMA 引擎**专干，跟 AIC/AIV 彻底错开！
4. **EMS 共享大书库 + 无训练 INT8 量化**：前缀复用（Context Caching，注意推理模型中间思考会致位置偏移故 Decode KV 默认不回存）降 TTFT **59%**；模型缓存让 671B 冷启动从 2560s 缩至 320s 且 DRAM 只需 **1×**；离线无训练分层 INT8 量化精度无损，单卡算力效率反超 H100/H800 基线！

> **一句话记住 CloudMatrix384**：UB 全对等总线拉平 384 颗 NPU 与全池内存，用 PDC 分离 + RDMA 隔离传活 KV + EP320 AIV-Direct 融合流水线跑飞 671B MoE！

---

## 附录 A：22 篇论文速查表

| # | 论文 | 出处 | 关键词 |
|---:|---|---|---|
| 1 | [MapReduce](https://www.usenix.org/legacy/events/osdi04/tech/dean.html) | OSDI 2004 | 切分、Shuffle、备份任务 |
| 2 | [Bigtable](https://www.usenix.org/legacy/events/osdi06/tech/chang.html) | OSDI 2006 | LSM-tree、Tablet、Chubby |
| 3 | [Spanner](https://www.usenix.org/conference/osdi12/technical-sessions/presentation/corbett) | OSDI 2012 | TrueTime、Paxos、外部一致性 |
| 4 | [eRPC](https://www.usenix.org/conference/nsdi19/presentation/kalia) | NSDI 2019 | 信用流控、UD、零拷贝 |
| 5 | [FaSST](https://www.usenix.org/conference/osdi16/technical-sessions/presentation/kalia) | OSDI 2016 | 双边 UD、协程、OCC |
| 6 | [Breakwater](https://www.usenix.org/conference/osdi20/presentation/cho) | OSDI 2020 | 服务端 Credit、过载控制 |
| 7 | [NEBULA](https://doi.org/10.1109/ISCA45697.2020.00027) | ISCA 2020 | LLC 缓冲、NACK、CAM |
| 8 | [HydraRPC](https://www.usenix.org/conference/atc24/presentation/ma) | USENIX ATC 2024 | CXL、非缓存共享、轮询 |
| 9 | [NetRPC](https://arxiv.org/abs/2212.08362) | NSDI 2023 | 网内计算、P4、幂等 |
| 10 | [vLLM / PagedAttention](https://arxiv.org/abs/2309.06180) | SOSP 2023 | 分页 KV、CoW、抢占 |
| 11 | [AlpaServe](https://www.usenix.org/conference/osdi23/presentation/li-zhouhan) | OSDI 2023 | 模型并行、统计复用 |
| 12 | [Transformer](https://arxiv.org/abs/1706.03762) | NeurIPS 2017 | 自注意力、多头、位置编码 |
| 13 | [RAG](https://arxiv.org/abs/2005.11401) | NeurIPS 2020 | 检索增强、DPR、热插拔 |
| 14 | [Chain-of-Thought](https://arxiv.org/abs/2201.11903) | NeurIPS 2022 | 思维链、涌现 |
| 15 | [DianNao](https://doi.org/10.1145/2541940.2541967) | ASPLOS 2014 | 访存优先、Scratchpad、16 位定点 |
| 16 | [NVIDIA A100](https://images.nvidia.com/aem-dam/en-zz/Solutions/data-center/nvidia-ampere-architecture-whitepaper.pdf) | NVIDIA 白皮书 2020 | Tensor Core、TF32、MIG |
| 17 | [NVIDIA Tesla](https://doi.org/10.1109/MM.2008.31) | IEEE Micro 2008 | SIMT、Warp、PTX |
| 18 | [CUDA](https://doi.org/10.1145/1365490.1365500) | ACM Queue 2008 | Grid/Block/Thread、共享内存 |
| 19 | [NVIDIA Pascal](https://images.nvidia.com/content/pdf/tesla/whitepaper/pascal-architecture-whitepaper.pdf) | NVIDIA 白皮书 2016 | HBM2、NVLink、统一内存 |
| 20 | [TPUv2 / TPUv3](https://doi.org/10.1145/3360307) | CACM 2020 | ICI、2D Torus、bf16、XLA |
| 21 | [AMD CDNA3](https://doi.org/10.1145/3712285.3759768) | SC 2025 | MI300X/MI325X、HBM3E、功耗 |
| 22 | [CloudMatrix384](https://arxiv.org/abs/2506.12708) | arXiv 2025 | UB、PDC、EP320、EMS |

## 附录 B：专有名词对照表

### 第一幕 · 存储与事务

| 英文 | 中文 | 一句话 |
|---|---|---|
| GFS | 谷歌文件系统 | 大块、三副本，MapReduce 的存储底座 |
| Master | 主节点 | 分派任务、管理元数据，不搬数据 |
| Splits | 输入分片 | MapReduce 把输入切成 16–64MB 的块 |
| Combiner | 本地合并 | 在 Map 端先做一次局部 Reduce，省 Shuffle |
| Shuffle | 洗牌 | 按 key 分区并把 Map 输出拉给 Reduce |
| Straggler | 慢节点 | 拖慢整体完成时间的掉队任务 |
| Backup Task | 备份任务 | 给慢任务再派一份，谁先完成算谁 |
| Atomic Rename | 原子重命名 | 用 rename 保证输出只提交一次 |
| Tablet | 平板/分区 | Bigtable 的水平分片，约 100–200MB |
| Chubby | 锁服务 | 5 副本 Paxos，兼做根表位置发现 |
| LSM-tree | 日志结构合并树 | 写日志→Memtable→SSTable，随机写变顺序写 |
| SSTable | 不可变有序表 | 磁盘上的“石板”，读不加锁 |
| Compaction | 合并 | Minor/Merging/Major 三兄弟，Major 清墓碑 |
| Bloom Filter | 布隆过滤器 | 快速判断“这个 key 肯定不在” |
| TrueTime | 真时间 | 返回 [earliest, latest] 时间区间 |
| Paxos | 帕克索斯 | 多数派共识，选主/复制日志 |
| 2PL / 2PC | 两阶段锁 / 两阶段提交 | 先加锁 / 先准备再提交 |
| Commit Wait | 提交等待 | 等到时间戳 s 确定过去才宣布提交 |
| t_safe | 安全时间线 | 只读事务 t ≤ t_safe 可读快照 |

### 第二幕 · 高性能 RPC

| 英文 | 中文 | 一句话 |
|---|---|---|
| RDMA | 远程直接内存访问 | 绕过远端 CPU 直接读写内存 |
| PFC | 优先流控 | 无损以太网用，可能引发死锁/队头阻塞 |
| BDP | 带宽时延积 | 在途数据量的上限 |
| Session Credits | 会话信用 | 限制在途包不超过 1 BDP |
| UD / QP | 无连接数据报 / 队列对 | UD 每核一个 QP 就能连全集群 |
| Doorbell Batching | 门铃批处理 | 一批发送共用一次网卡通知 |
| Coroutines | 协程 | 用户态切换，藏住网络等待 |
| OCC | 乐观并发控制 | 先读后校验，冲突再重试 |
| Receive Livelock | 接收活锁 | 过载时 CPU 全花在收包/拒绝上 |
| AQM | 主动队列管理 | 如 CoDel，提前丢包/拒绝 |
| Credit | 许可证 | Breakwater 的入场券，可为负 |
| AIMD | 加性增乘性减 | 经典拥塞控制 |
| LLC | 末级缓存 | 片上最后一级缓存，NEBULA 的小篮子 |
| NACK | 否认应答 | 硬件直接拒绝，提示已满/会超时 |
| CAM | 内容可寻址存储器 | 片上按内容匹配，用于重组 |
| DDIO | 网卡直写 LLC | Intel 的缓存直达技术 |
| CXL HDM | CXL 主机管理内存 | 跨主机共享的内存池 |
| P4 / RMT | 可编程交换机语言 / 匹配表流水线 | 网内计算的硬件基础 |
| INC | 网内计算 | 交换机在转发路径上顺手算 |
| ECN | 显式拥塞通知 | 交换机打标记，端点降速 |

### 第三幕 · LLM 推理与范式

| 英文 | 中文 | 一句话 |
|---|---|---|
| KV Cache | 键值缓存 | 解码时缓存的历史 K/V |
| PagedAttention | 分页注意力 | 把 KV Cache 按块分页管理 |
| KV Block | KV 块 | 默认 16 个 token 的页 |
| Block Table | 块表 | 逻辑块到物理块的映射 |
| CoW | 写时复制 | 共享前缀被改时才复制 |
| Swapping / Recomputation | 换出 / 重算 | 显存不足时的两种恢复 |
| Model Parallelism | 模型并行 | 把模型切到多卡 |
| Statistical Multiplexing | 统计复用 | 多模型共置，突发时互相借算力 |
| Intra-op / Inter-op | 算子内 / 算子间并行 | 低延迟 vs 高吞吐 |
| Self-Attention | 自注意力 | Q 与 K 匹配、加权 V |
| Multi-Head | 多头注意力 | 多组头看不同关系 |
| Masked Self-Attention | 掩码自注意力 | 遮住未来 token |
| Positional Encoding | 位置编码 | 给序列加顺序信息 |
| RAG | 检索增强生成 | 参数记忆 + 非参数检索 |
| DPR | 稠密段落检索 | 双塔编码器检索段落 |
| RAG-Sequence / RAG-Token | 按句 / 按词检索 | 两种生成时翻书方式 |
| Retrieval Collapse | 检索坍塌 | 模型学会忽略检索 |
| CoT | 思维链 | 先写步骤再给答案 |
| Emergent Ability | 涌现能力 | 到一定规模突然出现 |

### 第四幕 · AI 加速器与超节点

| 英文 | 中文 | 一句话 |
|---|---|---|
| Scratchpad | 片上便笺 | 专用缓冲区，替代通用 Cache |
| NFU | 神经网络功能单元 | DianNao 的乘加/激活流水线 |
| Loop Tiling | 循环分块 | 提高数据复用 |
| DMA | 直接内存访问 | 搬运数据不占 CPU |
| Tensor Core | 张量核心 | 矩阵乘加专用单元 |
| TF32 | TensorFloat-32 | 19 位浮点：8 位指数 + 10 位尾数 |
| Structured Sparsity | 结构化稀疏 | 2:4 稀疏，算力翻倍 |
| MIG | 多实例 GPU | 一颗卡硬切成多份 |
| SIMT | 单指令多线程 | 每线程独立 PC/寄存器 |
| Warp | 线程束 | 32 线程的执行组 |
| PTX | 并行线程执行 | NVIDIA 虚拟指令集 |
| CTA / Thread Block | 线程块 | 同块共享共享内存 |
| Coalescing | 合并访存 | 把分散访问合成大事务 |
| HBM2 | 高带宽显存 | Pascal 的 720GB/s 显存 |
| NVLink | NV 高速互联 | 卡间直连，160GB/s |
| ICI | 芯片间互联 | TPU 的片上直连网络 |
| 2D Torus | 二维环面 | TPU 的甜甜圈拓扑 |
| MXU | 矩阵单元 | TPU 的脉动阵列 |
| bf16 | 脑浮点 16 | 8 位指数 + 7 位尾数 |
| XLA | 加速线性代数 | 静态安排 DMA 与算子融合 |
| VGPR / SGPR | 向量 / 标量寄存器 | AMD GPU 的两种寄存器 |
| xGMI | AMD 卡间互联 | 多卡直连 |
| UB | 统一总线 | 华为超节点的全对等总线 |
| PDC | Prefill/Decode 分离 | 看题与答题拆开 |
| EP | 专家并行 | MoE 专家分到多卡 |
| EMS | 分布式缓存池 | 共享 KV/前缀缓存 |
| AIV | AI 向量核 | Ascend 的 Vector 核 |
| SDMA | 系统 DMA | 专搬大流量 All-to-All |
| MTP | 多 token 预测 | 一次预测多个 token |

