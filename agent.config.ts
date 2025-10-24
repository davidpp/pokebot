import { z, defineConfig } from "@botpress/runtime";

export default defineConfig({
  name: "pokebot",
  description: "An AI agent built with Botpress ADK",

  bot: {
    state: z.object({}),
  },

  user: {
    state: z.object({
      favoritePokemon: z.string().optional(),
    }),
  },
});
