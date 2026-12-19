import { settled } from "@ember/test-helpers";
import { setupTest } from "ember-qunit";
import { module, test } from "qunit";
import pretender from "discourse/tests/helpers/create-pretender";
import AiChatTranslationLocalizationUpdateAdapter from "discourse/plugins/ai-chat-translation/discourse/lib/ai-chat-translation-localization-update-adapter";
import ChatChannel from "discourse/plugins/chat/discourse/models/chat-channel";
import ChatMessage from "discourse/plugins/chat/discourse/models/chat-message";

class TestSubscriptionManager {
  constructor(channel) {
    this.channel = channel;
  }

  onMessage(_data, _globalId, lastMessageBusId) {
    this.lastMessageBusId = lastMessageBusId;
  }
}

class DisabledTestSubscriptionManager {
  constructor(channel) {
    this.channel = channel;
  }

  onMessage(_data, _globalId, lastMessageBusId) {
    this.lastMessageBusId = lastMessageBusId;
  }
}

module(
  "Unit | AI chat translation | localization update adapter",
  function (hooks) {
    setupTest(hooks);

    test("shares a localization between a message and its visible replies", async function (assert) {
      AiChatTranslationLocalizationUpdateAdapter.install(
        TestSubscriptionManager,
        () => true,
      );

      const channel = ChatChannel.create({ id: 1 });
      const message = ChatMessage.create(channel, { id: 10 });
      const reply = ChatMessage.create(channel, {
        id: 11,
        in_reply_to: { id: 10 },
      });
      channel.messagesManager.addMessages([message, reply]);
      const manager = new TestSubscriptionManager(channel);

      pretender.get(
        "/ai-chat-translation/channels/1/messages/10/localization.json",
        () => [
          200,
          { "Content-Type": "application/json" },
          JSON.stringify({
            source_hash: "current",
            localization: {
              locale: "fr",
              cooked: "<p>Bonjour</p>",
              source_hash: "current",
            },
          }),
        ],
      );

      manager.onMessage(
        {
          type: "ai_chat_localization_updated",
          chat_message_id: message.id,
          source_hash: "current",
        },
        null,
        1,
      );
      await settled();

      assert.strictEqual(manager.lastMessageBusId, 1);
      assert.deepEqual(message.aiChatLocalization, {
        locale: "fr",
        cooked: "<p>Bonjour</p>",
        source_hash: "current",
      });
      assert.strictEqual(
        reply.inReplyTo.aiChatLocalization,
        message.aiChatLocalization,
        "the quote shares the loaded translation",
      );

      channel.messagesManager.removeMessage(message);
      reply.inReplyTo.aiChatLocalization = null;
      manager.onMessage({
        type: "ai_chat_localization_updated",
        chat_message_id: message.id,
        source_hash: "current",
      });
      await settled();
      assert.deepEqual(
        reply.inReplyTo.aiChatLocalization,
        message.aiChatLocalization,
        "updates the quote when the original is outside the loaded page",
      );
    });

    test("an edit invalidates an in-flight translation for the message and its quote", async function (assert) {
      const channel = ChatChannel.create({ id: 3 });
      const message = ChatMessage.create(channel, { id: 30 });
      const reply = ChatMessage.create(channel, {
        id: 31,
        in_reply_to: { id: 30 },
      });
      channel.messagesManager.addMessages([message, reply]);
      channel.draft = ChatMessage.createDraftMessage(channel, {
        replyToMsg: { id: 30 },
      });

      const pending = Promise.withResolvers();
      pretender.get(
        "/ai-chat-translation/channels/3/messages/30/localization.json",
        (request) => {
          pending.resolve(request);
          return [
            200,
            { "Content-Type": "application/json" },
            JSON.stringify({
              source_hash: "before",
              localization: { locale: "fr", cooked: "<p>Bonjour</p>" },
            }),
          ];
        },
        true,
      );

      AiChatTranslationLocalizationUpdateAdapter.handle(channel, {
        type: "ai_chat_localization_updated",
        chat_message_id: message.id,
        source_hash: "before",
      });
      const request = await pending.promise;
      AiChatTranslationLocalizationUpdateAdapter.handle(
        channel,
        { type: "edit", chat_message: { id: message.id, excerpt: "Goodbye" } },
        () => true,
        (target) => {
          target.aiChatLocalization = null;
        },
      );
      pretender.resolve(request);
      await settled();

      assert.strictEqual(message.aiChatLocalization, null, "no stale body");
      assert.strictEqual(
        reply.inReplyTo.aiChatLocalization,
        null,
        "no stale quote",
      );
      assert.strictEqual(
        channel.draft.inReplyTo.aiChatLocalization,
        null,
        "no stale draft preview",
      );
      assert.strictEqual(reply.inReplyTo.excerpt, "Goodbye", "edited excerpt");
    });

    test("skips the fetch when the viewer is not automatically translating", async function (assert) {
      AiChatTranslationLocalizationUpdateAdapter.install(
        DisabledTestSubscriptionManager,
        () => false,
      );

      const channel = ChatChannel.create({ id: 2 });
      const message = ChatMessage.create(channel, { id: 20 });
      const initialLocalization = message.aiChatLocalization;
      channel.messagesManager.addMessages([message]);
      const manager = new DisabledTestSubscriptionManager(channel);
      let requests = 0;
      pretender.get(
        "/ai-chat-translation/channels/2/messages/20/localization.json",
        () => {
          requests++;
          return [200, { "Content-Type": "application/json" }, "{}"];
        },
      );

      manager.onMessage(
        {
          type: "ai_chat_localization_updated",
          chat_message_id: message.id,
          source_hash: "current",
        },
        null,
        1,
      );
      await settled();

      assert.strictEqual(manager.lastMessageBusId, 1);
      assert.strictEqual(requests, 0);
      assert.strictEqual(
        message.aiChatLocalization,
        initialLocalization,
        "the update leaves the existing translation untouched",
      );
    });
  },
);
