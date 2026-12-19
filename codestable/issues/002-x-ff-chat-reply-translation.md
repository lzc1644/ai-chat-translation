---
kind: issue
title: "Chat 回复引用跟随原消息翻译"
type: ff
status: closed
created: 2026-12-18
---

回复预览和已发送的引用原先只读原文摘要。现在按阅读者的翻译偏好展示被回复消息的有效译文；没有译文时显示原文，不额外调用 AI。

- 改动：`plugin.rb`、`chat_message_serializer_extension.rb` 和 `messages_query_extension.rb` 批量加载并返回引用译文。前端初始化器、更新适配器和 `ai-chat-translation-subscription.gjs` 同步正文、引用和草稿，分包版 Chat 通过频道及话题的插件插槽接收更新。
- 实时更新：频道和话题共享同一消息版本的请求。编辑、刷新或收到新版本时，旧请求失效，迟到的结果不能覆盖正文、引用或草稿预览。
- 验证：本地 Discourse `0ff6b3bb682` 通过 5 个序列化用例、4 个浏览器 QUnit 用例及临时系统测试。浏览器实测译文到达、编辑后回到原文、新译文到达及刷新后的引用；单测覆盖仅引用在当前页、编辑后旧响应迟到。另验证了频道和话题共享请求时两种响应顺序。
- codestable：无现有规格需要同步。
