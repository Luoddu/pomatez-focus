// Diagnostic metadata only: the original records remain the sync truth.
type RecordLike = {
  id: string; revision?: number; colorRevision?: number;
  startedAt: number; endedAt?: number; acceptedSeconds?: number; completedCount?: number;
  cloudSynced?: boolean; sync?: string; task: { source?: string; sourceKey?: string; quickTask?: unknown };
};
export const recordSyncKey = (source: string, r: RecordLike) =>
  JSON.stringify([source,r.id,r.revision,r.colorRevision,r.startedAt,r.endedAt,r.acceptedSeconds,r.completedCount]);
const completionCheck = "已尝试标记后续番茄，最终回读未能确认。请核对对应计划行后再手动同步。";
const holdKey = (key:string) => "pomatez-completion-check-v1:"+key;
export class SyncFailures {
  constructor(private store?:Pick<Storage,"getItem"|"setItem"|"removeItem">) {}
  private failures = new Map<string,{source:string;message:string;hold?:boolean}>();
  private activeChecks = new Set<string>();
  private verifyOnRetry = new Set<string>();
  // Reserve the recovery marker before a multi-row write. A full profile fails
  // before sending, and a crash between writing and saving the receipt is held.
  async withCompletionCheck<T>(source:string,r:RecordLike,writeAndSave:(verifyOnly:boolean)=>Promise<T>):Promise<T> {
    const key=recordSyncKey(source,r);
    const verifyOnly=!!this.store?.getItem(holdKey(key));
    if(this.activeChecks.has(key) || (verifyOnly && !this.verifyOnRetry.delete(key))) throw Error(completionCheck);
    this.store?.setItem(holdKey(key),"1");
    this.activeChecks.add(key);
    try {
      const result=await writeAndSave(verifyOnly);
      this.store?.removeItem(holdKey(key));
      return result;
    } catch(error) {
      if(!verifyOnly && !(error instanceof Error && error.message.endsWith(completionCheck))) this.store?.removeItem(holdKey(key));
      throw error;
    } finally { this.activeChecks.delete(key); }
  }
  has(source:string,r:RecordLike) {
    const key=recordSyncKey(source,r);
    if(this.failures.has(key)) return true;
    if(this.activeChecks.has(key)) return false;
    if(this.verifyOnRetry.has(key)) return false;
    try {
      if(!this.store?.getItem(holdKey(key))) return false;
      if(r.sync==="synced"){
        this.store.removeItem(holdKey(key));
        return false;
      }
    } catch {
      this.failures.set(key,{source,hold:true,message:"本机待核对状态无法读取，请恢复本机存储后再同步。"});
      return true;
    }
    // A persisted reservation after restart may only enter the read-only verifier.
    this.verifyOnRetry.add(key);
    return false;
  }
  add(source:string,r:RecordLike,message:string) {
    const key=recordSyncKey(source,r), hold=message.endsWith(completionCheck) || !!this.store?.getItem(holdKey(key));
    this.failures.set(key,{source,message,hold});
    if(hold) this.store?.setItem(holdKey(key),"1");
  }
  retry(source:string, matches?: (message:string) => boolean) {
    for(const [key,value] of Array.from(this.failures)) {
      if(value.source!==source || (matches && !matches(value.message))) continue;
      if(value.hold) this.verifyOnRetry.add(key);
      this.failures.delete(key);
    }
  }
  messages(source:string,records:RecordLike[]) {
    const pending = new Set(records.filter(r=>!r.cloudSynced && !r.task.quickTask &&
      (r.task.source==='local'||r.task.sourceKey===source)).map(r=>recordSyncKey(source,r)));
    for(const [key,value] of Array.from(this.failures))
      if(value.source===source&&!pending.has(key)) {
        if(value.hold) {
          try { this.store?.removeItem(holdKey(key)); } catch { continue; }
        }
        this.failures.delete(key);
      }
    return Array.from(this.failures).filter(([key,value])=>value.source===source&&pending.has(key)).map(([,v])=>v.message);
  }
}
