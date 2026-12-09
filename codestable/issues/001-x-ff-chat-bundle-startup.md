---
kind: issue
title: "Discourse Chat 分包后论坛启动失败"
type: ff
status: closed
created: 2026-12-09
---

Chat 未进入页面资产时，必需导入会在读取站点设置前抛错。Discourse `ea80a5885c9` 的 Chat 分包则保留了 `ChatMessage` 导出，但不再对外导出消息菜单和订阅管理器；这些类仍在 Chat 内部。两种条件均在本地复现，线上根因尚未确认。

- 改动：`assets/javascripts/discourse/initializers/ai-chat-translation.js` 将四个 Chat 导入改为可选。无消息模型就跳过初始化；有模型则保留随消息返回的译文显示；菜单与实时更新所需的三个模块齐全才一起启用。相关前端单测改用公开的 Chat 模型。
- 验证：用 Discourse `v2026.8.0` 与 `ea80a5885c9` 的导入转换器验证可选导入，并覆盖 Chat 缺席、分包、部分导出和旧版完整导出的初始化路径。未在站点部署或执行浏览器 QUnit。
- codestable：无现有规格需要同步。
