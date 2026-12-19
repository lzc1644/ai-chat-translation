import Helper from "@ember/component/helper";
import { service } from "@ember/service";

export default function subscribeToChatUpdates(api, onMessage) {
  class Subscribe extends Helper {
    @service messageBus;

    compute([channel, thread]) {
      this.unsubscribe?.();
      const path = thread
        ? `/chat/${channel.id}/thread/${thread.id}`
        : `/chat/${channel.id}`;
      const receive = (data) => onMessage(thread ?? channel, data);
      const lastId = thread
        ? thread.threadMessageBusLastId
        : channel.channelMessageBusLastId;
      this.messageBus.subscribe(path, receive, lastId);
      this.unsubscribe = () => this.messageBus.unsubscribe(path, receive);
    }

    willDestroy() {
      this.unsubscribe();
      super.willDestroy(...arguments);
    }
  }

  const subscription = <template>
    {{Subscribe @outletArgs.channel @outletArgs.thread}}
  </template>;
  api.renderInOutlet("chat-channel-above-messages", subscription);
  api.renderInOutlet("chat-thread-navbar-actions", subscription);
}
