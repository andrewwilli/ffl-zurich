import postgres from 'npm:postgres@3.4.9'
import {gameHandler} from './handler.mjs'
import {databaseOptions, gameStore} from './store.mjs'

let store: ReturnType<typeof gameStore> | undefined
Deno.serve(gameHandler('https://andrewwilli.github.io', (edition: string, hash: string, play: Function) => {
  store ??= gameStore(postgres(databaseOptions(Deno.env)))
  return store(edition, hash, play)
}))
