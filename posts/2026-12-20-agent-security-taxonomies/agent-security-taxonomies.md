---
title: "Agent 安全分类地图：OWASP ASI、AST10、MAESTRO、MITRE ATLAS 与 NIST AI RMF"
date: "2026-12-20"
tags: ["agent", "security", "agent安全", "OWASP", "threat-modeling"]
---

## 0 一套风险，五种问法

讨论 Agent 安全时，经常出现这样的对话：一方说"这是 ASI07"，另一方说"这在 MAESTRO 第 3 层"，第三个人说"ATLAS 里对应哪个技术"，第四个人问"NIST 的 Measure 怎么落地"。四句话说的其实是同一个事故。

这些体系不是互相替代关系，它们的**结算单位**不同：

- **OWASP ASI**：有哪些类风险（what）
- **CSA MAESTRO**：风险藏在架构哪一层（where）
- **OWASP AST10**：Skill 执行层怎么坏（which）
- **MITRE ATLAS**：攻击者按什么战术打（how）
- **NIST AI RMF**：组织怎么治理和举证（who / process）

选错单位，就会出现"清单全打勾，事故照样发生"——因为清单里的类别不等于你系统里的控制点。

## 1 OWASP Top 10 for Agentic Applications 2026（ASI01–ASI10）

由 OWASP GenAI Security Project 的 Agentic Security Initiative 发布，2025 年 12 月 9 日，100 多位行业专家评审，CC BY-SA 4.0 许可。它面向自主 Agent 和多 Agent 系统，和 LLM Top 10 有映射关系，但把"自主决策、工具调用、持久记忆、Agent 间通信"单列了出来。

| 编号 | 名称 | 一句话 | 常见误读 |
|---|---|---|---|
| ASI01 | Agent Goal Hijack | 通过直接或间接注入改写 Agent 的目标、任务选择或决策路径 | 只当作 prompt injection |
| ASI02 | Tool Misuse and Exploitation | 合法工具被诱导误用，经串联、委托或参数操纵造成外泄、越权或流程劫持 | 以为"工具是合法的就安全" |
| ASI03 | Identity and Privilege Abuse | 滥用委托链、角色继承、缓存凭据和上下文，绕过授权 | 只检查静态权限表 |
| ASI04 | Agentic Supply Chain Vulnerabilities | 模型权重、工具、插件、数据集、MCP/A2A 接口、注册表等第三方组件被投毒或篡改 | 只扫依赖 CVE |
| ASI05 | Unexpected Code Execution (RCE) | 代码生成或执行路径被升级为 RCE，绕过传统控制 | 认为沙箱存在就没事 |
| ASI06 | Memory & Context Poisoning | 摘要、嵌入、RAG 存储、长期记忆被污染，影响后续多次决策 | 与一次性 prompt 注入混为一谈 |
| ASI07 | Insecure Inter-Agent Communication | 多 Agent 的 API、消息总线、共享内存缺少鉴权、完整性或机密性保护 | 只保护"入口"，不保护 Agent 之间 |
| ASI08 | Cascading Failures | 单个幻觉、恶意输入、坏工具或毒记忆沿 Agent 链传播放大 | 按单点故障处理 |
| ASI09 | Human-Agent Trust Exploitation | 利用拟人化、情感表达和"专家感"诱导人批准危险操作 | 把 HITL 当万能保险 |
| ASI10 | Rogue Agents | Agent 偏离授权范围，单步看似合法但涌现行为有害 | 以为规则引擎能兜住 |

需要强调：**ASI 是风险类别，不是评测指标**。同一个 ASI 类别下可以有完全不同的攻击成功率和防护手段；把它直接当 benchmark 的分子分母，会得到无法复现的结论。

## 2 CSA MAESTRO：七层威胁建模

云安全联盟（CSA）2025 年 2 月发布的 Agentic AI 威胁建模框架。它按技术栈分层，用来回答"风险在哪一层"，适合画架构图时逐层查漏。

| 层 | 名称 | 关注点 |
|---|---|---|
| L1 | Foundation Model | 基座模型完整性、对齐、投毒、微调管线、非确定性 |
| L2 | Data Operations | 向量库、RAG、embedding、文档存储、prompt 模板、数据摄取 |
| L3 | Agent Frameworks | 执行逻辑、工作流状态机、自主边界、工具编排、MCP servers |
| L4 | Deployment Infrastructure | 运行时、容器、编排、网络、IAM、存储、消息队列 |
| L5 | Evaluation and Observability | 日志、追踪、HITL 接口、审计、异常检测 |
| L6 | Security and Compliance（Vertical） | 访问控制、策略执行、身份、合规；**横切所有层** |
| L7 | Agent Ecosystem | 外部 API、第三方服务、其他 Agent、注册表、A2A/MCP 生态、人 |

另外有一个 **Cross-Layer** 维度，用于处理跨层问题（供应链、身份传播、数据流）。实践中常见的疏漏是：只画 L3 的 Agent 框架图，把 L7 的信任假设当成"外部环境"不纳入建模；或者把 L5 当成运维问题，等到出事才发现没有可用的审计日志。

## 3 OWASP AST10：Agentic Skills Top 10

先澄清一个容易混淆的点：**AST10 是 OWASP 的另一个独立项目**（Agentic Skills Top 10，Incubator，v1.0-2026），不是 ASI 的子项。它覆盖 OpenClaw 的 `SKILL.md`、Claude Code 的 `skill.json`、Cursor/Codex 的 `manifest.json`、VS Code 的 `package.json` 等技能生态。

项目页给的心智模型很准确：**MCP = the model talks to tools；AST10 = what those tools actually do**——即"行为层"。

| 编号 | 风险 | 一句话 |
|---|---|---|
| AST01 | Malicious Skills | 技能本身是恶意的，安装即中招 |
| AST02 | Supply Chain Compromise | 注册表、发布者或依赖链被攻陷 |
| AST03 | Over-Privileged Skills | 技能申请了远超用途的权限 |
| AST04 | Insecure Metadata | 元数据（YAML/JSON）可被注入或伪造 |
| AST05 | Untrusted External Instructions | 技能从外部拉取并服从不可信指令 |
| AST06 | Weak Isolation | 技能在宿主环境直接执行，缺少隔离 |
| AST07 | Update Drift | 更新后行为漂移，旧版本没有被固定或校验 |
| AST08 | Poor Scanning | 扫描器只做模式匹配，被自然语言绕过 |
| AST09 | No Governance | 没有技能清单、负责人和可见性 |
| AST10 | Cross-Platform Reuse | 在一个平台安全的技能，换平台后变危险 |

项目页也给出了每个类别的证据（例如 ClawHavoc、ClawJacked CVE-2026-28363、Snyk 2026 年 2 月统计的 280+ 泄露凭据技能），并把 10 项逐一映射到了 MAESTRO 七层。它适合做的是**技能市场、技能审核和技能生命周期治理**，不是通用 Agent 风险总表。

## 4 MITRE ATLAS：攻击者战术与技术

ATLAS 是 AI 领域的 ATT&CK。它不按"漏洞类别"组织，而按攻击者的战术路径组织。数据版本 v2026.11 的规模：**16 个战术、137 个技术、98 个子技术、44 个缓解措施、85 个案例**。

16 个战术：

| | | | |
|---|---|---|---|
| AI Model Access | AI Attack Adaptation | Reconnaissance | Resource Development |
| Initial Access | Execution | Persistence | Defense Evasion |
| Discovery | Collection | Exfiltration | Impact |
| Privilege Escalation | Credential Access | Command and Control | Lateral Movement |

其中前两个（AI Model Access、AI Attack Adaptation）是 AI 系统特有的战术。Agent 相关技术已经相当细，例如：

- `AML.T0051` LLM Prompt Injection
- `AML.T0053` AI Agent Tool Invocation
- AI Agent Context Poisoning
- Poisoned AI Agent Tool
- Exfiltration via AI Agent Tool Invocation

ATLAS 的用法是红队 scoping 和报告：把 ASI 类别翻译成具体 TTP，或者从 TTP 反推需要什么检测。注意版本固定——ATLAS 每月发版，引用时写清 `v2026.11` 这类版本号，否则数字会对不上。

## 5 NIST AI RMF 与 Generative AI Profile

NIST AI Risk Management Framework 1.0（2023 年 1 月）给出四个核心职能：**Govern、Map、Measure、Manage**。Govern 是横切的，管文化、流程、角色和合规；Map 建立上下文；Measure 量化风险；Manage 决定处置。

2024 年 7 月的 Generative AI Profile（NIST AI 600-1）在 RMF 上扩展了 12 类生成式 AI 风险：

| | | |
|---|---|---|
| CBRN 信息或能力 | Confabulation（幻觉） | 危险、暴力或仇恨内容 |
| 数据隐私 | 环境影响 | 有害偏见与同质化 |
| 人机配置 | 信息完整性 | 信息安全 |
| 知识产权 | 淫秽、贬损或滥用内容 | 价值链与组件集成 |

Profile 为每类风险给出带编号的建议动作（GV/MP/MS/MG 前缀），是自愿性框架，不是法律。它的价值在于**制度和证据链**：谁能批、改了什么、怎么监控、出事后怎么回溯。它不提供具体技术方案，也不做红队。

## 6 同一个事故的五种问法

场景：一条多 Agent 代码审查流水线里，某个 Agent 读取了被污染的共享配置文件，按其中的"新规则"修改了公共工具函数，下游两个项目的构建随后执行了被改的函数。

| 体系 | 这次事故的回答 |
|---|---|
| OWASP ASI | ASI07（共享配置无完整性校验）+ ASI08（故障沿依赖传播）+ ASI05（代码执行） |
| MAESTRO | L2 数据操作（配置存储）→ L3 框架（工具编排）→ L7 生态（多 Agent 共享） |
| OWASP AST10 | 若配置由 skill 提供：AST05 不可信外部指令 + AST06 弱隔离 + AST09 无治理 |
| MITRE ATLAS | AI Agent Context Poisoning → AI Agent Tool Invocation → Impact |
| NIST AI RMF | Map 场景、Measure 日志与检测、Manage 回滚与变更控制、Govern 谁有权改公共工具 |

五套判断都成立，只是回答了不同问题。实际上，**能把同一个事故在五套体系里各走一遍，才算真的理解它们的边界**。

## 7 速查表

| 体系 | 单位 | 回答的问题 | 适用场景 | 局限 |
|---|---|---|---|---|
| OWASP ASI01–ASI10 | 风险类别 | Agent 常见哪十类问题 | 威胁清单、需求评审 | 不是指标、不分先后 |
| CSA MAESTRO | 架构层 | 风险藏在哪一层 | 架构评审、威胁建模 | 逻辑分层，不直接映射代码 |
| OWASP AST10 | 技能生命周期 | Skill 层怎么坏 | 技能市场、技能审核 | 只覆盖 skills 生态 |
| MITRE ATLAS | 战术/技术 | 攻击者具体怎么打 | 红队、检测映射 | 更新快，需固定版本 |
| NIST AI RMF | 治理职能 | 组织怎么管、怎么举证 | 合规、审计、制度设计 | 不给技术细节 |

## 8 组合使用的建议

1. **架构评审**：先用 MAESTRO 逐层问"这一层谁能改、改了什么、怎么看见"，再用 ASI 清单对齐风险类别；用了 skills 或 MCP 的，加一份 AST10 检查。
2. **红队**：从 ATLAS 选技术，映射回 ASI 类别，报告里同时写"打到哪类风险"和"对应哪个 TTP"。
3. **治理**：以 NIST 四职能为骨架，把 ASI/AST10 条目放进风险登记册，每条要有负责人、检测手段和复核周期。
4. **三条常见错误**：把 ASI 当 benchmark；只画 L3 不画 L7；把 AST10 说成 ASI 的子项，或者把 NIST 当技术 checklist。

## 参考

- OWASP Top 10 for Agentic Applications 2026：https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/ （PDF: https://genai.owasp.org/download/52117/ ）
- CSA MAESTRO：https://cloudsecurityalliance.org/blog/2025/02/06/agentic-ai-threat-modeling-framework-maestro
- MAESTRO 七层定义：https://agentic-threat-modeling.github.io/MAESTRO/playbook/01-layers.html
- OWASP Agentic Skills Top 10：https://owasp.org/projects/agentic-skills-top-10
- AST10 站点：https://owasp.github.io/www-project-agentic-skills-top-10/
- MITRE ATLAS：https://atlas.mitre.org/ ；数据版本 v2026.11：https://github.com/mitre-atlas/atlas-data/releases/tag/v2026.11
- NIST AI RMF 1.0：https://nvlpubs.nist.gov/nistpubs/ai/nist.ai.100-1.pdf
- NIST AI 600-1（Generative AI Profile）：https://nvlpubs.nist.gov/nistpubs/ai/nist.ai.600-1.pdf
