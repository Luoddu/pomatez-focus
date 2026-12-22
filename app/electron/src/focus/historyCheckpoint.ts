import fs from "fs";

type Row = {record_id:string; last_modified_time?:number; fields:Record<string, unknown>};
type Entry = {stamp:number; row:Row};
export type HistoryCheckpoint = {
  load:(scope:string)=>Entry[];
  save:(scope:string, entries:Entry[])=>void;
};

// This is an encrypted, disposable read cache. Never use it to authorize writes.
export function diskHistoryCheckpoint(file:string, seal:(s:string)=>Buffer, open:(b:Buffer)=>string):HistoryCheckpoint {
  return {
    load(scope) {
      try {
        const data=JSON.parse(open(fs.readFileSync(file)));
        return data.scope===scope && Array.isArray(data.entries) && data.entries.every((v:any)=>
          v && Number.isSafeInteger(v.stamp) && typeof v.row?.record_id==="string" && v.row.fields) ? data.entries : [];
      } catch { return []; }
    },
    save(scope,entries) {
      fs.writeFileSync(file+".tmp",seal(JSON.stringify({scope,entries})),{mode:0o600});
      fs.renameSync(file+".tmp",file);
    }
  };
}

export async function readChangedHistory(scope:string, store:HistoryCheckpoint,
  inventory:{record_id:string;last_modified_time?:number}[], fields:string[],
  fetchRows:(ids:string[])=>Promise<Row[]>, force:boolean) {
  const stamps=new Map<string,number>();
  for(const item of inventory) {
    if(typeof item.record_id!=="string" || !item.record_id || stamps.has(item.record_id))
      throw Error("历史记录目录重复或不完整，未合并");
    stamps.set(item.record_id,Number.isSafeInteger(item.last_modified_time) ? item.last_modified_time! : 0);
  }
  const cached=new Map(store.load(scope).map(e=>[e.row.record_id,e]));
  const changed=Array.from(stamps.keys()).filter(id=>force || !stamps.get(id) || cached.get(id)?.stamp!==stamps.get(id));
  for(let i=0;i<changed.length;i+=64) {
    const ids=changed.slice(i,i+64), wanted=new Set(ids);
    const rows=await fetchRows(ids);
    if(!Array.isArray(rows)) throw Error("历史明细读取不完整");
    for(const row of rows) {
      if(!row?.fields || !wanted.delete(row.record_id)) throw Error("历史明细返回了重复或未知行");
      const kept:Record<string,unknown>={};
      for(const field of fields) if(row.fields[field]!==undefined) kept[field]=row.fields[field];
      const stamp=Number.isSafeInteger(row.last_modified_time) ? row.last_modified_time! : 0;
      if(stamp && stamp<stamps.get(row.record_id)!) throw Error("历史明细版本暂时落后于目录，请重新读取");
      cached.set(row.record_id,{stamp,row:{record_id:row.record_id,fields:kept}});
    }
    if(wanted.size) throw Error("历史记录目录已变化，请重新读取");
    store.save(scope,Array.from(cached.values()));
  }
  // A removed row is absent only after every inventory page succeeded.
  const current=Array.from(stamps.keys(),id=>cached.get(id)!);
  if(current.length!==cached.size) store.save(scope,current);
  return current.map(e=>e.row);
}
