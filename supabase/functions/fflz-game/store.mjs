// Read only the project endpoint from the injected URL. Never pass its credentials to the driver.
export function databaseOptions(env) {
  const password=env.get('FFLZ_DB_PASSWORD')
  if(!password) throw Error('Missing game credential')
  const endpoint=new URL(env.get('SUPABASE_DB_URL'))
  const match=/^postgres(\.[a-z0-9]{20})?$/.exec(decodeURIComponent(endpoint.username))
  if(!match || !['postgres:','postgresql:'].includes(endpoint.protocol)) throw Error('Unexpected DB endpoint')
  return {
    host:endpoint.hostname, port:Number(endpoint.port || 5432), database:'postgres',
    username:'fflz_game'+(match[1]||''), password,
    ssl:true, prepare:false, max:1, idle_timeout:10, connect_timeout:6,
  }
}

// Lock just this edition until the change commits. The hash expires with the transaction.
export function gameStore(sql) {
  return (edition, hash, play) => sql.begin(async tx=>{
    await tx`select set_config('fflz.invite_hash', ${hash}, true)`
    const [game]=await tx`
      select id, pack, state, deadline, revision, access_hashes -> ${hash}::text as manager
      from fflz.editions
      where id=${edition} and current_user='fflz_game'
        and access_hashes ? ${hash}
      for update`
    if(!game || !Number.isInteger(game.manager))return null
    const {changed,view}=play(game)
    if(changed){
      const saved=await tx`
        update fflz.editions set state=${tx.json(game.state)}, revision=revision+1
        where id=${edition} and revision=${game.revision}
        returning revision`
      if(saved.length!==1)throw Error('Unconfirmed save')
    }
    return view
  })
}
