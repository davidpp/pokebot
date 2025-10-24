import { Conversation, actions, user } from "@botpress/runtime";

export const Chat = new Conversation({
  channel: "chat.channel",
  state: {},

  async handler({ message, execute }) {
    user.state ||= {};

    actions.browser.captureScreenshot.asTool;
    const favoritePokemon = user.state.favoritePokemon;

    let instructions =
      "You are a helpful Pokemon assistant. Help users find information about Pokemon.";

    if (favoritePokemon) {
      instructions += ` The user's favorite Pokemon is ${favoritePokemon}. Remember to mention this when greeting them or when relevant to the conversation.`;
    } else {
      instructions +=
        " Ask the user about their favorite Pokemon early in the conversation and remember it for future interactions.";
    }

    await execute({
      instructions,
      tools: [
        actions.findPokemon.asTool(),
        actions.browser.captureScreenshot.asTool(),
      ],
    });
  },
});
