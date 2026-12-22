import { useEffect, useState } from "react";

type DayNote = { tone: string; mark: string; heart: boolean; cellLabel?: string };
export type CalendarNotes = Record<string, DayNote>;

export function useCalendarNotes() {
  const [notes,setNotes] = useState<CalendarNotes>({});
  const [noteError,setNoteError] = useState(false);
  useEffect(() => {
    let revision = 0;
    const refresh = async () => {
      const id = ++revision;
      try {
        const days = await (window as any).focusApi?.calendarNotes?.();
        if (id === revision && days) {setNotes(days); setNoteError(false);}
      } catch {if (id === revision) setNoteError(true);}
    };
    void refresh(); window.addEventListener("focus",refresh);
    return () => {revision++; window.removeEventListener("focus",refresh);};
  }, []);
  return { notes, noteError };
}
