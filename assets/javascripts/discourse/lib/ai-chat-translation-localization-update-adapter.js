import { ajax } from "discourse/lib/ajax";

const EVENT_TYPE = "ai_chat_localization_updated";
const installedManagers = new WeakSet();
const pendingLocalizations = new Map();

function matchingMessages(stream, id) {
  const matches = new Set();
  for (const message of stream.messagesManager.messages) {
    if (message.id === id) {
      matches.add(message);
    }
    if (message.inReplyTo?.id === id) {
      matches.add(message.inReplyTo);
    }
  }
  if (stream.draft?.inReplyTo?.id === id) {
    matches.add(stream.draft.inReplyTo);
  }
  return [...matches];
}

export default class AiChatTranslationLocalizationUpdateAdapter {
  static install(ManagerClass, shouldFetch, applyPayload) {
    if (installedManagers.has(ManagerClass)) {
      return;
    }

    installedManagers.add(ManagerClass);
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      ManagerClass.prototype,
      "onMessage",
    );

    Object.defineProperty(ManagerClass.prototype, "onMessage", {
      configurable: true,
      get() {
        const originalOnMessage = originalDescriptor.get
          ? originalDescriptor.get.call(this)
          : originalDescriptor.value.bind(this);
        const onMessage = (...args) => {
          const [data] = args;
          const result = originalOnMessage(...args);

          AiChatTranslationLocalizationUpdateAdapter.handle(
            this.thread ?? this.channel,
            data,
            shouldFetch,
            applyPayload,
          );

          return result;
        };

        Object.defineProperty(this, "onMessage", {
          configurable: true,
          value: onMessage,
        });
        return onMessage;
      },
    });
  }

  static handle(stream, data, shouldFetch = () => true, applyPayload) {
    if (data.type === "edit" || data.type === "refresh") {
      pendingLocalizations.delete(data.chat_message.id);
      for (const message of matchingMessages(stream, data.chat_message.id)) {
        message.excerpt = data.chat_message.excerpt;
        applyPayload(message, data.chat_message);
        message.incrementVersion();
      }
      return;
    }

    if (data.type !== EVENT_TYPE) {
      return;
    }

    const id = data.chat_message_id;
    const message = matchingMessages(stream, id).find(shouldFetch);
    if (!message) {
      return;
    }

    const pending = pendingLocalizations.get(id);
    if (pending?.sourceHash === data.source_hash) {
      pending.streams.add(stream);
      return;
    }

    const update = { sourceHash: data.source_hash, streams: new Set([stream]) };
    pendingLocalizations.set(id, update);
    this.fetch(message).then((payload) => {
      if (pendingLocalizations.get(id) !== update) {
        return;
      }
      pendingLocalizations.delete(id);
      if (payload.source_hash !== update.sourceHash) {
        return;
      }

      for (const target of update.streams) {
        for (const currentMessage of matchingMessages(target, id)) {
          currentMessage.aiChatLocalization = payload.localization;
          currentMessage.aiChatTranslationOutdated = false;
          currentMessage.aiChatTranslationRequested = false;
          currentMessage.incrementVersion();
        }
      }
    });
  }

  static fetch(message) {
    return ajax(
      `/ai-chat-translation/channels/${message.channel.id}/messages/${message.id}/localization.json`,
    ).catch(() => ({}));
  }
}
