import { getOwner } from "@ember/owner";
import { setupTest } from "ember-qunit";
import { module, test } from "qunit";
import { logIn } from "discourse/tests/helpers/qunit-helpers";
import I18n from "discourse-i18n";
import aiChatTranslationInitializer from "discourse/plugins/ai-chat-translation/discourse/initializers/ai-chat-translation";
import * as ChatMessageInteractorModule from "discourse/plugins/chat/discourse/lib/chat-message-interactor" with {
  discourseImport: "optional",
};
import ChatChannel from "discourse/plugins/chat/discourse/models/chat-channel";
import ChatMessage from "discourse/plugins/chat/discourse/models/chat-message";

module("Unit | AI chat translation | chat-message", function (hooks) {
  setupTest(hooks);

  test("selects exact/base locale translations and respects current translation preferences", function (assert) {
    const owner = getOwner(this);
    logIn(owner);

    const currentUser = owner.lookup("service:current-user");
    currentUser.user_option.automatically_translate = true;
    currentUser.user_option.show_original_content = true;

    const siteSettings = owner.lookup("service:site-settings");
    siteSettings.chat_enabled = true;
    siteSettings.discourse_ai_enabled = true;
    siteSettings.ai_translation_enabled = true;
    siteSettings.ai_chat_translation_enabled = true;
    siteSettings.content_localization_enabled = true;

    aiChatTranslationInitializer.initialize(owner);

    const oldLocale = I18n.locale;
    I18n.locale = "fr_CA";

    const channel = ChatChannel.create({ id: 1, status: "open" });
    const message = ChatMessage.create(channel, {
      id: 10,
      user: currentUser,
      cooked: "<p>Hello</p>",
      excerpt: "Hello",
      ai_chat_localizations: [
        { locale: "fr", cooked: "<p>Bonjour</p>", source_hash: "hash" },
      ],
      can_translate_chat_message: true,
    });

    assert.deepEqual(message.aiChatLocalization, {
      locale: "fr",
      cooked: "<p>Bonjour</p>",
      source_hash: "hash",
    });
    assert.strictEqual(message.aiChatLocalizations, undefined);
    assert.strictEqual(message.cooked, "<p>Bonjour</p>");

    const draft = ChatMessage.createDraftMessage(channel, {
      inReplyTo: message,
    });
    assert.strictEqual(draft.inReplyTo.excerpt, "Bonjour", "composer preview");

    const reply = ChatMessage.create(channel, {
      id: 11,
      cooked: "<p>Yes</p>",
      ai_chat_localizations: [{ locale: "fr", cooked: "<p>Oui</p>" }],
      in_reply_to: {
        id: 10,
        excerpt: "Hello",
        ai_chat_localizations: [
          { locale: "fr", cooked: "<p>Salut</p>" },
          { locale: "fr_CA", cooked: "<p><strong>Bonjour</strong></p>" },
        ],
      },
    });
    assert.strictEqual(reply.cooked, "<p>Oui</p>", "reply body");
    assert.strictEqual(
      reply.inReplyTo.excerpt,
      "Bonjour",
      "saved reply preview",
    );

    message.toggleAiChatTranslation();
    assert.strictEqual(message.cooked, "<p>Hello</p>");
    assert.strictEqual(draft.inReplyTo.excerpt, "Hello", "original preview");
    currentUser.user_option.automatically_translate = false;
    assert.strictEqual(
      reply.inReplyTo.excerpt,
      "Hello",
      "automatic translation off",
    );

    I18n.locale = oldLocale;

    if (!ChatMessageInteractorModule?.default) {
      return;
    }

    const interactor = new ChatMessageInteractorModule.default(owner, message);
    assert.true(
      interactor.secondaryActions.some(
        (action) => action.id === "aiChatTranslate",
      ),
    );
    assert.true(
      interactor.secondaryActions.some(
        (action) => action.id === "aiChatToggleTranslation",
      ),
    );
  });
});
