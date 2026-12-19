# Alan AI Software Development Framework (ASDF)

公开 Agent Skill：**alan-ai-development** · V3.0.0。

面向多 AI 软件研发的契约驱动方法：Claude 主导产品及视觉设计，GPT/Dot 主导技术与工程实施，产品负责人审批。兼顾用户体验、历史功能、质量、资产持久化及跨会话恢复。

## 使用

- 支持 Agent Skills 的宿主：安装或复制整个 `skills/alan-ai-development` 文件夹到该宿主支持的 Skill 目录，保留 references 子目录；在项目中明确调用 `alan-ai-development`。
- 其他具备网页/文件读取能力的 AI：提供 SKILL.md 与完整规范的链接或文件，明确要求读取并执行。不能访问网络的 AI 可使用下载的离线文件夹。
- 复现：记录所采用的 Git Commit 与版本。不要把公开内容视为自动授权或自动更新现有项目契约。

入口： [SKILL.md](SKILL.md) · [完整规范](references/FRAMEWORK.md) · [维护流程](references/MAINTENANCE.md) · [经验模板](references/LESSON-TEMPLATE.md) · [更新记录](CHANGELOG.md)。

Agent Skills 采用开放的 SKILL.md 格式，各平台安装和自动发现能力不同。此仓库分支是独立公开发布区，不是软件业务分支。完整迁移到专用仓库后可更新入口。
