// Persistencia de Ascensión. Versionado optimista para dos pestañas o instancias de Vercel.
import fs from 'node:fs';
import path from 'node:path';

const ROUNDS=7;
const clone=value=>value==null?value:structuredClone(value);
const key=(scope,day,player,game)=>[scope,day,player,game].join(':');
export function fileAscension(file=null){
  let rows={};
  if(file){try{rows=JSON.parse(fs.readFileSync(file,'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}}
  function save(next){
    if(file){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(next));fs.renameSync(file+'.tmp',file)}
    rows=next;
  }
  return {
    // La partida diaria terminada se queda en la clasificación con el alias; el resto se borra (lib/borrado.mjs).
    async erase(player,alias){
      save(Object.fromEntries(Object.values(rows).filter(row=>row.player_hash!==player||row.game===0&&row.finished_at)
        .map(row=>row.player_hash===player?{...row,player_hash:alias,state:{},version:row.version+1}:row).map(row=>[key(row.scope,row.day,row.player_hash,row.game),row])));
    },
    async get(scope,day,player,game){return clone(rows[key(scope,day,player,game)]||null)},
    async put(row,expectedVersion){
      const id=key(row.scope,row.day,row.player_hash,row.game),previous=rows[id];
      if(expectedVersion===null?!!previous:!previous||previous.version!==expectedVersion)return false;
      save({...rows,[id]:clone(row)});return true;
    },
    async latest(scope,day,player){return Math.max(-1,...Object.values(rows).filter(row=>row.scope===scope&&row.day===day&&row.player_hash===player).map(row=>row.game))},
    async scores(scope,day,edition){return Object.values(rows).filter(row=>row.scope===scope&&row.day===day&&row.edition===edition&&row.game===0&&row.finished_at).map(row=>row.score)},
    // Diarias terminadas de una edición: solo la categoría y el nombre canónico de cada ronda.
    async answers(scope,day,edition){return Object.values(rows).filter(row=>row.scope===scope&&row.day===day&&row.edition===edition&&row.game===0&&row.finished_at)
      .map(row=>({player:row.player_hash,answers:Array.from({length:ROUNDS},(_,i)=>({category:row.state.results?.[i]?.category??null,answer:row.state.results?.[i]?.answer??null}))}))},
    // Días con la diaria terminada de un jugador, para su racha.
    async days(scope,player){return Object.values(rows).filter(row=>row.scope===scope&&row.player_hash===player&&row.game===0&&row.finished_at).map(row=>row.day)}
  };
}

export function supabaseAscension({call,endpoint,pageSize=1000}){
  const url=query=>`${endpoint('ascension_runs')}?${new URLSearchParams(query)}`;
  async function pages(query){
    const rows=[];
    for(let offset=0;;offset+=pageSize){
      const page=await(await call(url({...query,offset:String(offset),limit:String(pageSize)}))).json();
      rows.push(...page);if(page.length<pageSize)return rows;
    }
  }
  const finished={game:'eq.0',finished_at:'not.is.null'};
  const identity=(scope,day,player,game)=>({scope:`eq.${scope}`,day:`eq.${day}`,player_hash:`eq.${player}`,game:`eq.${game}`});
  return {
    async get(scope,day,player,game){
      const [row]=await(await call(url({...identity(scope,day,player,game),select:'*',limit:'1'}))).json();return row||null;
    },
    async put(row,expectedVersion){
      const headers={'Content-Type':'application/json',Prefer:'return=representation'};
      if(expectedVersion===null){
        headers.Prefer+=',resolution=ignore-duplicates';
        const response=await call(url({on_conflict:'scope,day,player_hash,game'}),{method:'POST',headers,body:JSON.stringify(row)});
        return (await response.json()).length===1;
      }
      const response=await call(url({...identity(row.scope,row.day,row.player_hash,row.game),version:`eq.${expectedVersion}`}),{method:'PATCH',headers,body:JSON.stringify(row)});
      return (await response.json()).length===1;
    },
    async latest(scope,day,player){
      const [row]=await(await call(url({scope:`eq.${scope}`,day:`eq.${day}`,player_hash:`eq.${player}`,select:'game',order:'game.desc',limit:'1'}))).json();return row?.game??-1;
    },
    async scores(scope,day,edition){
      return (await pages({scope:`eq.${scope}`,day:`eq.${day}`,edition:`eq.${edition}`,...finished,select:'score',order:'player_hash'})).map(row=>row.score);
    },
    // De cada partida solo viajan los nombres: con las fuentes y los ejemplos de cada resultado serían varios KB por jugador.
    async answers(scope,day,edition){
      const fields=Array.from({length:ROUNDS},(_,i)=>`c${i}:state->results->${i}->>category,a${i}:state->results->${i}->>answer`);
      return (await pages({scope:`eq.${scope}`,day:`eq.${day}`,edition:`eq.${edition}`,...finished,select:['player_hash',...fields].join(','),order:'player_hash'}))
        .map(row=>({player:row.player_hash,answers:fields.map((_,i)=>({category:row['c'+i]??null,answer:row['a'+i]??null}))}));
    },
    async days(scope,player){
      return (await pages({scope:`eq.${scope}`,player_hash:`eq.${player}`,...finished,select:'day',order:'day'})).map(row=>row.day);
    }
  };
}
