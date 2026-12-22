import { useGoalPopover } from "./useGoalPopover";
import React, { useState } from "react";
import type { FocusSession } from "../session";
import {
  researchGoal,
  researchWeeks,
  saveResearchGoal,
} from "../research";
import { goalProgressRatio } from "../weekgoal";
import { formatEffective } from "../weights";
import type { TomatoWeights } from "../weights";

export default function ResearchGoal({
  records,
  weights,
  goals, onGoals, selected, onSelect, now,
}: {
  records: FocusSession[];
  weights?: TomatoWeights;
  goals: Record<string, number>;
  onGoals: (goals: Record<string, number>) => void;
  selected: boolean;
  onSelect: () => void;
  now: number;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const count = Math.round(
    researchWeeks(records, now, 1)[0].count * (weights?.research ?? 1) * 100
  ) / 100;
  const goal = researchGoal(now, goals);
  const editor = useGoalPopover(() => {
    setInput(String(goal));
    setError("");
  });
  const save = () => {
    try {
      onGoals(saveResearchGoal(Date.now(), Number(input)));
      editor.close();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <span className="weekgoal research-weekgoal" {...editor.bindings}>
      <button
        type="button"
        className={`weekgoal-chip research-goal${
          count >= goal ? " met" : ""
        }`}
        aria-label="查看科研番茄月历"
        aria-pressed={selected}
        aria-describedby="research-goal-help"
        aria-expanded={editor.open}
        onClick={() => { onSelect(); editor.close(); }}
        onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); editor.show(); } }}
      >
        <span
          className="wg-fill"
          style={{ width: `${goalProgressRatio(count, goal) * 100}%` }}
        />
        <span className="wg-text">
          科研 <span className="wg-now">{formatEffective(count)}</span>/<span className="wg-goal">{goal}</span>
          {count >= goal ? " ✓" : ""}
        </span>
      </button>
      <span id="research-goal-help" hidden>点击查看科研番茄；悬停或按 ↓ 设置科研周目标</span>
      {editor.open && (
        <div
          className="weekgoal-pop"
          role="dialog"
          aria-label="科研本周目标"
        >
          <div className="weekgoal-row">
            <input
              type="number"
              min={1}
              max={350}
              step={1}
              aria-label="科研本周目标数"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
              }}
            />
            <button
              type="button"
              className="btn-small outline"
              onClick={save}
            >
              保存
            </button>
          </div>
          {error ? (
            <div className="weekgoal-error" role="alert">
              {error}
            </div>
          ) : (
            <div className="weekgoal-hint">
              仅本周生效，其他周默认
              40。只统计科研红番茄，总周目标不变。
            </div>
          )}
        </div>
      )}
    </span>
  );
}
