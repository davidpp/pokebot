import { Action, z } from "@botpress/runtime";
import Pokedex from "pokedex-promise-v2";

const P = new Pokedex();

export const findPokemon = new Action({
  name: "findPokemon",
  description: "Find a Pokemon by name using the PokeAPI",
  input: z.object({
    name: z.string().describe("The name of the Pokemon to find"),
  }),
  output: z.object({
    id: z.number(),
    name: z.string(),
    height: z.number(),
    weight: z.number(),
    types: z.array(z.string()),
    abilities: z.array(z.string()),
    sprites: z.object({
      front_default: z.string().nullable(),
    }),
  }),
  async handler(input) {
    const pokemon = await P.getPokemonByName(input.name.toLowerCase());

    return {
      id: pokemon.id,
      name: pokemon.name,
      height: pokemon.height,
      weight: pokemon.weight,
      types: pokemon.types.map((t: any) => t.type.name),
      abilities: pokemon.abilities.map((a: any) => a.ability.name),
      sprites: {
        front_default: pokemon.sprites.front_default,
      },
    };
  },
});
